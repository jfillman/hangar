import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-sans-condensed/500.css';
import '@fontsource/ibm-plex-sans-condensed/600.css';
import '@fontsource/ibm-plex-sans-condensed/700.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ApiProvider } from '@backstage/core-app-api';
import { translationApiRef } from '@backstage/core-plugin-api/alpha';
import { alertApiRef, featureFlagsApiRef, configApiRef, discoveryApiRef, errorApiRef, fetchApiRef, identityApiRef } from '@backstage/core-plugin-api';
import { catalogApiRef } from '@backstage/plugin-catalog-react';
import { scaffolderApiRef } from '@backstage/plugin-scaffolder-react';
import { UnifiedThemeProvider } from '@backstage/theme';
import CssBaseline from '@material-ui/core/CssBaseline';
import { ProductMark } from '@jfillman/clearance-ui';
import { BackstageClearanceProvider } from '@jfillman/plugin-clearance';
import { ClearancePage } from './vendor/clearance-ui/src';
import { AutopilotMark } from './vendor/plugins/autopilot/AutopilotMark';
import { AutopilotPage } from './vendor/plugins/autopilot/AutopilotPage';
import { idpDarkTheme } from './vendor/app/theme/idpThemes';
import { HangarMark } from './vendor/app/brand/HangarMark';
import { Nav } from './nav';
import { fetchApi } from './mock/fetch';

// Backstage as the portal draws it: the app's own theme and sidebar order (packages/app/src/modules), and the two
// left-nav apps as their plugins mount them (each page wrapped in BackstageClearanceProvider over Backstage's discovery
// and fetch APIs). The fetch API answers from ./mock: no backend, no Clearance, no gateway.

class Registry {
  constructor(private m: Map<string, unknown>) {}
  get(ref: { id: string }) { return this.m.get(ref.id) as any; }
}
const none = { subscribe: () => ({ unsubscribe() {} }) };
const registry = new Registry(new Map<string, unknown>([
  [discoveryApiRef.id, { getBaseUrl: async (id: string) => `${window.location.origin}/api/${id}` }],
  [fetchApiRef.id, fetchApi],
  [featureFlagsApiRef.id, { isActive: () => false, registerFlag: () => {}, getRegisteredFlags: () => [], save: () => {} }],
  [translationApiRef.id, (() => {
    const make = (ref: any) => { const msgs = ref.getDefaultMessages?.() ?? ref.messages ?? {}; return { ready: true, t: (k: string, o?: any) => { let m = msgs[k] ?? k; if (o) Object.keys(o).forEach(x => { m = m.replace(`{{${x}}}`, o[x]).replace(`{{ ${x} }}`, o[x]); }); return m; } }; };
    return { getTranslation: make, translation$: (ref: any) => ({ subscribe: (fn: any) => { (typeof fn === 'function' ? fn : fn.next)?.(make(ref)); return { unsubscribe() {} }; } }) };
  })()],
  [errorApiRef.id, { post: () => {}, error$: () => none }],
  [alertApiRef.id, { post: () => {}, alert$: () => none }],
  [configApiRef.id, {
    getOptionalConfig: () => undefined, getOptionalString: () => undefined, getOptionalNumber: () => undefined,
    getOptionalBoolean: () => undefined, getOptional: () => undefined, has: () => false, keys: () => [],
    getString: (k: string) => { throw new Error(`no config ${k}`); }, getConfig: (k: string) => { throw new Error(`no config ${k}`); },
  }],
  [identityApiRef.id, {
    getCredentials: async () => ({ token: 'demo' }),
    getBackstageIdentity: async () => ({ type: 'user', userEntityRef: 'user:default/james', ownershipEntityRefs: ['user:default/james', 'group:default/platform-admins'] }),
    getProfileInfo: async () => ({ displayName: 'james' }),
    signOut: async () => {},
  }],
  [catalogApiRef.id, { getEntities: async () => ({ items: [] }), queryEntities: async () => ({ items: [], totalItems: 0, pageInfo: {} }), getEntityByRef: async () => undefined }],
  [scaffolderApiRef.id, { listTemplatingExtensions: async () => ({}), scaffold: async () => { throw new Error('not in the demo'); } }],
]));

const items = [
  { to: '/home', text: 'Home', icon: <HangarMark glyph="hangar" size={24} /> },
  { to: '/tower', text: 'Tower', icon: <HangarMark glyph="tower" size={24} /> },
  { to: '/autopilot', text: 'Autopilot', icon: <AutopilotMark size={24} /> },
  { to: '/clearance', text: 'Clearance', icon: <ProductMark product="clearance" size={24} /> },
  { to: '/catalog', text: 'Airframe', icon: <HangarMark glyph="airframe" size={24} /> },
  { to: '/create', text: 'New Airframe', icon: <HangarMark glyph="airframe" size={24} /> },
];

createRoot(document.getElementById('root')!).render(
  <ApiProvider apis={registry}>
    <UnifiedThemeProvider theme={idpDarkTheme}>
      <CssBaseline />
      <BrowserRouter>
        <Nav items={items}>
          <Routes>
            <Route path="/clearance" element={<BackstageClearanceProvider><ClearancePage /></BackstageClearanceProvider>} />
            <Route path="/autopilot" element={<BackstageClearanceProvider><AutopilotPage /></BackstageClearanceProvider>} />
            <Route path="*" element={<Navigate to="/clearance" replace />} />
          </Routes>
        </Nav>
      </BrowserRouter>
    </UnifiedThemeProvider>
  </ApiProvider>,
);
