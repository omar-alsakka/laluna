import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { Account, Client, Databases, ID, Query, Storage, Teams } from 'appwrite';

export const APPWRITE_ENDPOINT = 'https://fra.cloud.appwrite.io/v1';
export const APPWRITE_PROJECT_ID = '6b111f95000adc2186c4';
export const APPWRITE_DATABASE_ID = 'laluna-catalog';
export const APPWRITE_CATEGORIES_ID = 'categories';
export const APPWRITE_PRODUCTS_ID = 'products';
export const APPWRITE_DISCOUNTS_ID = 'discounts';
export const APPWRITE_BUCKET_ID = 'catalog-images';
export const APPWRITE_ADMIN_TEAM_ID = '6b112601002eef7eb34a';

export interface AppwriteServices {
  client: Client;
  account: Account;
  databases: Databases;
  storage: Storage;
  teams: Teams;
}

let services: AppwriteServices | null = null;

export function getAppwriteServices(): AppwriteServices | null {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return null;
  if (!services) {
    const client = new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID);
    services = { client, account: new Account(client), databases: new Databases(client), storage: new Storage(client), teams: new Teams(client) };
  }
  return services;
}

export { ID, Query };
