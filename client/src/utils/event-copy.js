const legacyNameSuffix = /\s*\(demo (?:listing|screening)\)\s*$/i;
const legacyDescriptionPrefix =
  /^demo listing:\s*sample inventory only(?:; inspired by current India event categories)?[.!]?\s*(?:not an official ticket(?: or valid entry pass| offer)?[.!]?\s*)?/i;

export const admissionNotice = 'Reservations here do not grant entry.';

export function eventNameLabel(name) {
  return (name ?? '').replace(legacyNameSuffix, '');
}

export function eventDescriptionLabel(description) {
  return (description ?? '').replace(legacyDescriptionPrefix, '');
}

export function eventCodePrefix(code = '') {
  return /^demo_/i.exec(code)?.[0] ?? '';
}

export function eventCodeLabel(code) {
  return (code ?? '').slice(eventCodePrefix(code).length);
}

export function hasSimulatedInventory(event) {
  return (
    Boolean(eventCodePrefix(event.eventCode)) ||
    legacyNameSuffix.test(event.name ?? event.eventName ?? '') ||
    legacyDescriptionPrefix.test(event.description ?? '')
  );
}
