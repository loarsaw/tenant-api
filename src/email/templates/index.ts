import { EmailJobType } from '../../queue/emailQueue';
import { EmailTemplate } from './userInvited';
import { userInvitedTemplate, UserInvitedData }       from './userInvited';
import { apiKeyRotatedTemplate, ApiKeyRotatedData }   from './apiKeyRotated';
import { rateLimitWarningTemplate, RateLimitWarningData } from './rateLimitWarning';

export type { EmailTemplate };

/**
 * Resolve and render a template.
 * Returns the rendered { subject, html, text } ready to pass to sendMail().
 *
 * @throws if the job type is unknown or the payload is missing required fields
 */
export function resolveTemplate(
  type:    EmailJobType,
  payload: Record<string, unknown>
): EmailTemplate {
  switch (type) {
    case 'userInvited':
      return userInvitedTemplate(payload as unknown as UserInvitedData);

    case 'apiKeyRotated':
      return apiKeyRotatedTemplate(payload as unknown as ApiKeyRotatedData);

    case 'rateLimitWarning':
      return rateLimitWarningTemplate(payload as unknown as RateLimitWarningData);

    default: {
      const _: never = type;
      void _;
      throw new Error(`Unknown email job type: ${String(type)}`);
    }
  }
}
