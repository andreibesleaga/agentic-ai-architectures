/**
 * Customer entity — identification and validation.
 */

export interface CustomerRecord {
  id: number;
  clientId: string;
  name: string;
  email?: string;
  createdAt: string;
}

export function isValidClientId(clientId: string): boolean {
  return clientId.length >= 3 && clientId.length <= 64;
}
