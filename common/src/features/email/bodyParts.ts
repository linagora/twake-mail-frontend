import type { EmailBodyPart } from '@linagora/jmap-client-ts'

/** The parts of an email; a body list is left out when it was not asked for */
interface EmailParts {
  attachments: EmailBodyPart[]
  htmlBody?: EmailBodyPart[]
  textBody?: EmailBodyPart[]
}

/**
 * The email without the nameless body parts the server lists among its
 * attachments too: the lone inline `text/html` of a `multipart/alternative`
 * is the body, not a file (#1394)
 */
export function withoutBodyParts<T extends EmailParts>(email: T): T {
  const bodyPartIds = new Set(
    [...(email.htmlBody ?? []), ...(email.textBody ?? [])].map(
      part => part.partId
    )
  )
  // A named part is a file, even one the server also shows as the body
  const attachments = email.attachments.filter(
    part =>
      (part.name ?? '') !== '' ||
      part.partId === null ||
      !bodyPartIds.has(part.partId)
  )
  return attachments.length === email.attachments.length
    ? email
    : { ...email, attachments }
}
