/**
 * Screens that are written and tested but wait for their API. While a value is false, the address shows the
 * "later release" page and no other screen links to it. When the server has the API and the contract has been
 * compared (docs/design/*_requirements.md), set the value to true: nothing else has to be connected.
 */
export const BACKEND_READY: Readonly<Record<'plans' | 'capa' | 'backup' | 'lotSearch' | 'badgeSwitch', boolean>> = {
  plans: false, // F3: GET/POST /plans…
  capa: false, // F7: /capa, /capa-actions
  backup: false, // F18: /backups/settings…
  lotSearch: false, // F12: GET /lots/search, by serial number or supplier lot
  badgeSwitch: false, // F1: POST /auth/switch, and a security decision
};
