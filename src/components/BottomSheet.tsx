import { useI18n } from '../services/i18n';
import { useSimStore } from '../store/useSimStore';
import type { DrawerTab } from '../types/simContract';
import { BuildCatalogDrawer } from './build/BuildCatalogDrawer';
import { RefinerDrawer } from './craft/RefinerDrawer';
import { DevQaDrawer } from './dev/DevQaDrawer';
import { CraftDrawer } from './drawers/CraftDrawer';
import { FleetDrawer } from './drawers/FleetDrawer';
import { MetaDrawer } from './drawers/MetaDrawer';
import { SavesDrawer } from './drawers/SavesDrawer';
import { SettingsDrawer } from './drawers/SettingsDrawer';
import { SprintDrawer } from './drawers/SprintDrawer';
import { DiscoveryAtlasModal } from './discovery/DiscoveryAtlasModal';
import { EconomyDashboardDrawer } from './economy/EconomyDashboardDrawer';
import { MarketExchangeModal } from './economy/MarketExchangeModal';
import { HangarWorkshopModal } from './hangar/HangarWorkshopModal';
import { ConstellationTreeModal } from './meta/ConstellationTreeModal';
import { UniversalNotesDrawer } from './notes/UniversalNotesDrawer';
import { FederatedSearchDrawer } from './search/FederatedSearchDrawer';
import { GalaxyStarMapModal } from './universe/GalaxyStarMapModal';
import { PortalWarpModal } from './universe/PortalWarpModal';
import { CreatorVaultDrawer } from './vault/CreatorVaultDrawer';
import { MusicPlayerDrawer } from './audio/MusicPlayerDrawer';
import { CreditsAndLegalModal } from './legal/CreditsAndLegalModal';
import { M3BottomSheet } from './ui/M3BottomSheet';

const SHEET_HEADER: Record<
  Exclude<DrawerTab, 'none'>,
  { titleKey: string; subtitleKey: string }
> = {
  build: { titleKey: 'sheets.buildTitle', subtitleKey: 'sheets.buildSubtitle' },
  terraform: { titleKey: 'terraform.title', subtitleKey: 'hud.flattenHint' },
  craft: { titleKey: 'sheets.craftTitle', subtitleKey: 'sheets.craftSubtitle' },
  refiner: { titleKey: 'refiner.title', subtitleKey: 'refiner.subtitle' },
  economy: { titleKey: 'economy.title', subtitleKey: 'economy.subtitle' },
  market: { titleKey: 'market.title', subtitleKey: 'market.subtitle' },
  fleet: { titleKey: 'sheets.fleetTitle', subtitleKey: 'sheets.fleetSubtitle' },
  hangar: { titleKey: 'hangar.title', subtitleKey: 'hangar.subtitle' },
  tools: { titleKey: 'hangar.tabTools', subtitleKey: 'hangar.subtitle' },
  sprint: { titleKey: 'sheets.sprintTitle', subtitleKey: 'sheets.sprintSubtitle' },
  meta: { titleKey: 'sheets.metaTitle', subtitleKey: 'sheets.metaSubtitle' },
  constellation: { titleKey: 'constellation.title', subtitleKey: 'constellation.subtitle' },
  starmap: { titleKey: 'universe.starMapTitle', subtitleKey: 'universe.starMapSubtitle' },
  portal: { titleKey: 'universe.portalTitle', subtitleKey: 'universe.portalSubtitle' },
  atlas: { titleKey: 'discovery.atlasTitle', subtitleKey: 'discovery.atlasSubtitle' },
  search: { titleKey: 'sheets.searchTitle', subtitleKey: 'sheets.searchSubtitle' },
  vault: { titleKey: 'sheets.vaultTitle', subtitleKey: 'sheets.vaultSubtitle' },
  notes: { titleKey: 'sheets.notesTitle', subtitleKey: 'sheets.notesSubtitle' },
  music: { titleKey: 'sheets.musicTitle', subtitleKey: 'sheets.musicSubtitle' },
  legal: { titleKey: 'sheets.legalTitle', subtitleKey: 'sheets.legalSubtitle' },
  saves: { titleKey: 'sheets.savesTitle', subtitleKey: 'sheets.savesSubtitle' },
  settings: { titleKey: 'sheets.settingsTitle', subtitleKey: 'sheets.settingsSubtitle' },
  qa: { titleKey: 'qa.title', subtitleKey: 'qa.subtitle' },
};

/**
 * Material Design 3 Bottom Sheet router wrapping all colony drawer panels
 * inside accessible M3BottomSheet.
 */
export function BottomSheet() {
  const { t } = useI18n();
  const activeDrawer = useSimStore((s) => s.ui.activeDrawer);
  const phase = useSimStore((s) => s.ui.phase);
  const closeDrawer = useSimStore((s) => s.ui.closeDrawer);

  const isOpen = phase === 'playing' && activeDrawer !== 'none' && activeDrawer !== 'terraform';
  const meta = activeDrawer !== 'none' ? SHEET_HEADER[activeDrawer] : null;

  return (
    <M3BottomSheet
      open={Boolean(isOpen && meta)}
      heading={meta ? t(meta.titleKey) : ''}
      subtitle={meta ? t(meta.subtitleKey) : undefined}
      onClose={() => closeDrawer()}
    >
      {activeDrawer === 'build' && <BuildCatalogDrawer />}
      {activeDrawer === 'craft' && <CraftDrawer />}
      {activeDrawer === 'refiner' && <RefinerDrawer />}
      {activeDrawer === 'economy' && <EconomyDashboardDrawer />}
      {activeDrawer === 'market' && <MarketExchangeModal />}
      {activeDrawer === 'fleet' && <FleetDrawer />}
      {activeDrawer === 'hangar' && <HangarWorkshopModal initialTab="starships" />}
      {activeDrawer === 'tools' && <HangarWorkshopModal initialTab="tools" />}
      {activeDrawer === 'sprint' && <SprintDrawer />}
      {activeDrawer === 'meta' && <MetaDrawer />}
      {activeDrawer === 'constellation' && <ConstellationTreeModal />}
      {activeDrawer === 'starmap' && <GalaxyStarMapModal />}
      {activeDrawer === 'portal' && <PortalWarpModal />}
      {activeDrawer === 'atlas' && <DiscoveryAtlasModal />}
      {activeDrawer === 'search' && <FederatedSearchDrawer />}
      {activeDrawer === 'vault' && <CreatorVaultDrawer />}
      {activeDrawer === 'notes' && <UniversalNotesDrawer />}
      {activeDrawer === 'music' && <MusicPlayerDrawer />}
      {activeDrawer === 'legal' && <CreditsAndLegalModal />}
      {activeDrawer === 'saves' && <SavesDrawer />}
      {activeDrawer === 'settings' && <SettingsDrawer />}
      {activeDrawer === 'qa' && <DevQaDrawer />}
    </M3BottomSheet>
  );
}
