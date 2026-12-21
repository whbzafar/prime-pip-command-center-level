// The shared MetaQuotes terminal currently serves MT4 even with startup_version=5.
export const terminals = {
  'MT5 demo': 'https://web.metatrader.app/terminal?lang=en',
  'MT4': 'https://metatraderweb.app/trade?demo_all_servers=1&startup_version=4&lang=en&save_password=off',
};
export type Terminal = keyof typeof terminals;
