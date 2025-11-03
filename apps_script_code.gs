// ===========================================================
// MyFinanceClub Web App Backend — Google Apps Script
// ===========================================================

// === CONFIGURATION ===
const props = PropertiesService.getScriptProperties();
const SHEET_ID = props.getProperty('SHEET_ID'); // Google Sheet ID
const SHEET_NAME = 'MyFinanceClub DATABASE';    // Sheet name
const SECRET_KEY = props.getProperty('SECRET_KEY');
const NOTIFY_EMAIL = props.getProperty('NOTIFY_EMAIL'); // Admin email
const WHATSAPP_TOKEN = props.getProperty('WHATSAPP_TOKEN'); 
const WHATSAPP_PHONE_ID = props.getProperty('WHATSAPP_PHONE_ID');
const WHATSAPP_RECIPIENT = props.getProperty('WHATSAPP_RECIPIENT');

function corsJson(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON)
    .setHeader('Access-Control-Allow-Origin', '*')
    .setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    .setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function doPost(e) {
  try {
    if (!e.postData || !e.postData.contents) {
      return corsJson({ status: 'error', message: 'No POST data received' });
    }

    const body = JSON.parse(e.postData.contents);

    if (!body.secret || body.secret !== SECRET_KEY) {
      return corsJson({ status: 'error', message: 'Unauthorized: invalid secret' });
    }

    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Timestamp','BorrowerName','EmployeeNo','Email','Phone','Principal','InterestRate','DueDate',
        'AmountPayable','LateFee','Bank','Account','Branch','FinancialJSON','FilesSaved','Reference'
      ]);
    }

    let filesSaved = [];
    if (body.files && Array.isArray(body.files)) {
      const folderName = 'MyFinanceClub_Application_Files';
      let folder = DriveApp.getFoldersByName(folderName);
      folder = folder.hasNext() ? folder.next() : DriveApp.createFolder(folderName);
      body.files.forEach(f => {
        try {
          const bytes = Utilities.base64Decode(f.data);
          const blob = Utilities.newBlob(bytes, f.mime, f.name);
          const file = folder.createFile(blob);
          filesSaved.push(file.getUrl());
        } catch (err) {
          console.log('File save error: ' + err);
        }
      });
    }

    const principal = parseFloat(body.principal) || 0;
    const amountPayable = principal * 1.4;
    const lateFee = amountPayable * 0.01 * 3;
    const reference = 'MFC-' + new Date().getTime();

    const row = [
      body.timestamp || new Date().toISOString(),
      (body.borrowerName || '').toString().trim(),
      (body.employeeNo || '').toString().trim(),
      (body.borrowerEmail || '').toString().trim(),
      (body.borrowerPhone || '').toString().trim(),
      principal,
      body.interestRate || '',
      body.dueDate || '',
      amountPayable.toFixed(2),
      lateFee.toFixed(2),
      (body.banking && body.banking.bank_name) || '',
      (body.banking && body.banking.bank_account) || '',
      (body.banking && body.banking.bank_branch) || '',
      JSON.stringify(body.financial || {}),
      filesSaved.join(' | '),
      reference
    ];
    sheet.appendRow(row);

    if (NOTIFY_EMAIL) {
      const subject = `New Loan Application — ${body.borrowerName || 'Unknown'} (${reference})`;
      const message = `A new loan application has been submitted.

Borrower: ${body.borrowerName || '-'}
Employee No: ${body.employeeNo || '-'}
Loan Amount: R${principal.toFixed(2)}
Amount Payable: R${amountPayable.toFixed(2)}
Late Fee (max 3 days): R${lateFee.toFixed(2)}
Due Date: ${body.dueDate || '-'}
Reference: ${reference}

Open Sheet: https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;
      MailApp.sendEmail(NOTIFY_EMAIL, subject, message);
    }

    if (WHATSAPP_TOKEN && WHATSAPP_PHONE_ID && WHATSAPP_RECIPIENT) {
      const payload = {
        messaging_product: 'whatsapp',
        to: WHATSAPP_RECIPIENT,
        type: 'text',
        text: { body: `New Loan Application
Name: ${body.borrowerName}
Amount: R${principal.toFixed(2)}
Amount Payable: R${amountPayable.toFixed(2)}
Late Fee (max 3 days): R${lateFee.toFixed(2)}
Due Date: ${body.dueDate}
Ref: ${reference}` }
      };
      try {
        UrlFetchApp.fetch(`https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_ID}/messages`, {
          method: 'post',
          contentType: 'application/json',
          headers: { Authorization: 'Bearer ' + WHATSAPP_TOKEN },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true
        });
      } catch(err) {
        console.log('WhatsApp send error: ' + err);
      }
    }

    return corsJson({ status: 'success', message: 'Application saved successfully', reference: reference });

  } catch (err) {
    return corsJson({ status: 'error', message: err.message });
  }
}

function doOptions(e) { return corsJson({ ok: true }); }
