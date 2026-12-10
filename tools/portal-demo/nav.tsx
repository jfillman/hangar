import type { ReactNode } from 'react';
import { Sidebar, SidebarDivider, SidebarGroup, SidebarItem, SidebarPage, SidebarSpace, sidebarConfig, Link, useSidebarOpenState } from '@backstage/core-components';
import { makeStyles } from '@material-ui/core';
import MenuIconM from '@material-ui/icons/Menu';
import SearchIconM from '@material-ui/icons/Search';
import SettingsIconM from '@material-ui/icons/Settings';
import { LogoFull } from './vendor/app/LogoFull';
import { LogoIcon } from './vendor/app/LogoIcon';

// @material-ui/icons is CommonJS: under Vite the default import can arrive as the module object.
const cjs = (m: any) => m?.default ?? m;
const MenuIcon = cjs(MenuIconM);
const SearchIcon = cjs(SearchIconM);
const SettingsIcon = cjs(SettingsIconM);

// The backstage app's sidebar (packages/app/src/modules/nav/Sidebar.tsx) in the same order: logo, search, then Home,
// Tower, Autopilot, Clearance, Catalog (Airframe), Create (New Airframe), and settings at the foot. Search and settings
// are plain entries here; the demo opens only Autopilot and Clearance.
const useLogo = makeStyles({
  root: { width: sidebarConfig.drawerWidthClosed, height: 3 * sidebarConfig.logoHeight, display: 'flex', flexFlow: 'row nowrap', alignItems: 'center', marginBottom: -14 },
  link: { width: sidebarConfig.drawerWidthClosed, marginLeft: 24 },
});
function Logo() {
  const c = useLogo();
  const { isOpen } = useSidebarOpenState();
  return <div className={c.root}><Link to="/" underline="none" className={c.link} aria-label="Home">{isOpen ? <LogoFull /> : <LogoIcon />}</Link></div>;
}

export function Nav({ items, children }: { items: Array<{ to: string; text: string; icon: ReactNode }>; children: ReactNode }) {
  return (
    <SidebarPage>
      <Sidebar>
        <Logo />
        <SidebarGroup label="Search" icon={<SearchIcon />} to="/search">
          <SidebarItem icon={SearchIcon} to="/search" text="Search" />
        </SidebarGroup>
        <SidebarDivider />
        <SidebarGroup label="Menu" icon={<MenuIcon />}>
          {items.map(i => <SidebarItem key={i.to} icon={() => <>{i.icon}</>} to={i.to} text={i.text} />)}
        </SidebarGroup>
        <SidebarSpace />
        <SidebarDivider />
        <SidebarGroup label="Settings" icon={<SettingsIcon />} to="/settings">
          <SidebarItem icon={SettingsIcon} to="/settings" text="Settings" />
        </SidebarGroup>
      </Sidebar>
      {children}
    </SidebarPage>
  );
}
