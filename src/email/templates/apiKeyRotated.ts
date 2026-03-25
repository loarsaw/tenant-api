import { EmailTemplate } from './userInvited';

export interface ApiKeyRotatedData {
  ownerName:    string;
  ownerEmail:   string;
  tenantName:   string;
  keyPrefix:    string;   
  oldKeyId:     string;
  expiresAt:    string;   
  rotatedByName: string;  
  rotatedAt:    string;   
}

export function apiKeyRotatedTemplate(data: ApiKeyRotatedData): EmailTemplate {
  const subject = `[Security] API key rotated for ${data.tenantName}`;

  const expiresDate = new Date(data.expiresAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone:  'UTC',
  });

  const rotatedDate = new Date(data.rotatedAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone:  'UTC',
  });

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 0; padding: 0; background: #f5f5f5; color: #1a1a1a; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .header { background: #7c2d12; padding: 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; font-weight: 600; }
    .header p  { color: #fed7aa; margin: 8px 0 0; font-size: 14px; }
    .body { padding: 32px; }
    .body p { margin: 0 0 16px; line-height: 1.6; }
    .alert-box { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 6px; padding: 16px; margin: 20px 0; }
    .alert-box p { margin: 4px 0; font-size: 14px; color: #92400e; }
    .alert-box strong { color: #7c2d12; }
    .detail-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0; }
    .detail-box p { margin: 4px 0; font-size: 14px; color: #475569; }
    .detail-box strong { color: #0f172a; }
    .mono { font-family: 'Menlo', 'Courier New', monospace; background: #f1f5f9; padding: 2px 6px; border-radius: 3px; font-size: 13px; }
    .footer { padding: 20px 32px; border-top: 1px solid #e2e8f0; text-align: center; }
    .footer p { margin: 0; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>API Key Rotated</h1>
      <p>Security notification for ${escHtml(data.tenantName)}</p>
    </div>
    <div class="body">
      <p>Hi <strong>${escHtml(data.ownerName)}</strong>,</p>
      <p>
        An API key for your organisation <strong>${escHtml(data.tenantName)}</strong>
        was rotated by <strong>${escHtml(data.rotatedByName)}</strong> on
        ${escHtml(rotatedDate)} UTC.
      </p>

      <div class="alert-box">
        <p><strong>Your old key will stop working at:</strong></p>
        <p style="font-size:16px; font-weight:600; margin-top:8px;">${escHtml(expiresDate)} UTC</p>
        <p style="margin-top:8px;">Update any services using the old key before this deadline.</p>
      </div>

      <div class="detail-box">
        <p><strong>New key prefix:</strong> <span class="mono">${escHtml(data.keyPrefix)}...</span></p>
        <p><strong>Old key ID:</strong> <span class="mono">${escHtml(data.oldKeyId)}</span></p>
        <p><strong>Rotated by:</strong> ${escHtml(data.rotatedByName)}</p>
        <p><strong>Rotated at:</strong> ${escHtml(rotatedDate)} UTC</p>
        <p><strong>Old key expires:</strong> ${escHtml(expiresDate)} UTC</p>
      </div>

      <p>
        If you did not perform this rotation, your account may be compromised.
        Revoke all keys immediately and contact your security team.
      </p>
    </div>
    <div class="footer">
      <p>This is an automated security notification — please do not reply to this email.</p>
    </div>
  </div>
</body>
</html>`;

  const text = `
[Security] API key rotated for ${data.tenantName}

Hi ${data.ownerName},

An API key for ${data.tenantName} was rotated by ${data.rotatedByName} on ${rotatedDate} UTC.

Your old key will stop working at: ${expiresDate} UTC
Update any services using the old key before this deadline.

New key prefix : ${data.keyPrefix}...
Old key ID     : ${data.oldKeyId}
Rotated by     : ${data.rotatedByName}
Rotated at     : ${rotatedDate} UTC
Old key expires: ${expiresDate} UTC

If you did not perform this rotation, your account may be compromised.
Revoke all keys immediately and contact your security team.
`.trim();

  return { subject, html, text };
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}