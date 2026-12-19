import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';

import { COMPANION_ID_KEY, tvName } from '@/constants/companion';
import { logError } from '@/constants/log';

export interface CompanionIdentity {
  readonly id: string;
  readonly name: string;
}

async function storedOrNewId(): Promise<string> {
  const stored = await SecureStore.getItemAsync(COMPANION_ID_KEY);
  if (stored !== null && stored !== '') {
    return stored;
  }
  const id = Crypto.randomUUID();
  await SecureStore.setItemAsync(COMPANION_ID_KEY, id);
  return id;
}

async function companionId(): Promise<string> {
  try {
    return await storedOrNewId();
  } catch (error) {
    logError('[Companion] Could not keep the TV id:', error);
    return Crypto.randomUUID();
  }
}

export async function loadCompanionIdentity(): Promise<CompanionIdentity> {
  return { id: await companionId(), name: tvName(Device.deviceName) };
}
