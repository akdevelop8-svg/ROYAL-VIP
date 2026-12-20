export interface RoyalSupportChannel {
  id: 'channel' | 'group' | 'account';
  enLabel: string;
  buttonLabel: string;
  handle: string;
  url: string;
}

export const ROYAL_SUPPORT_LINKS: RoyalSupportChannel[] = [
  {
    id: 'channel',
    enLabel: 'Channel',
    buttonLabel: 'Open Channel',
    handle: '@ROYAL14211',
    url: 'https://t.me/ROYAL14211',
  },
  {
    id: 'group',
    enLabel: 'Group',
    buttonLabel: 'Open Group',
    handle: '@ROYALERRR',
    url: 'https://t.me/ROYALERRR',
  },
  {
    id: 'account',
    enLabel: 'Personal Account',
    buttonLabel: 'Open Account',
    handle: '@INVESTFORROYALITY',
    url: 'https://t.me/INVESTFORROYALITY',
  },
];

export const ROYAL_ANNOUNCEMENT_GROUP = ROYAL_SUPPORT_LINKS[1];
