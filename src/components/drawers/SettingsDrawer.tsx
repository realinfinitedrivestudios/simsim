import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  Accessibility,
  Bell,
  Camera,
  Cloud,
  Eye,
  FolderCog,
  Keyboard,
  Monitor,
  Palette,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Globe2, Languages } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { isCloudSyncConfigured } from '../../services/cloudSyncEngine';
import { useI18n } from '../../services/i18n';
import { getVaultStorageUsageBytes } from '../../services/localAssetVault';
import {
  cancelAllColonyNotifications,
  scheduleExpeditionNotification,
} from '../../services/localNotifications';
import { getPlatformKind } from '../../services/nativeBridge';
import { getPlayBillingStatus } from '../../services/playBillingHook';
import { getWakeLockDiagnostics, syncWakeLock } from '../../services/wakeLockManager';
import { useSimStore } from '../../store/useSimStore';
import { KEYBINDING_LIST, formatKeyCode } from '../../systems/keybindingManager';
import type {
  CameraPreset,
  ColorblindMode,
  GraphicsQualityPreset,
  KeybindingAction,
  LightingMood,
  SheetHeightMode,
  SupportedLocale,
  TextScale,
  ThemeMode,
} from '../../types/simContract';
import { TactileButton } from '../TactileButton';

type SettingsTab = 'display' | 'accessibility' | 'controls' | 'audio' | 'saves';

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTab; labelKey: string; icon: typeof Monitor }> = [
  { id: 'display', labelKey: 'sheets.tabDisplay', icon: Monitor },
  { id: 'accessibility', labelKey: 'sheets.tabAccessibility', icon: Accessibility },
  { id: 'controls', labelKey: 'sheets.tabControls', icon: Keyboard },
  { id: 'audio', labelKey: 'sheets.tabAudio', icon: Volume2 },
  { id: 'saves', labelKey: 'sheets.tabSaves', icon: FolderCog },
];

const LIGHTING_OPTIONS: ReadonlyArray<{ id: LightingMood; labelKey: string }> = [
  { id: 'auto', labelKey: 'photo.moodAuto' },
  { id: 'daylight', labelKey: 'photo.moodDaylight' },
  { id: 'golden', labelKey: 'photo.moodGolden' },
  { id: 'twilight', labelKey: 'photo.moodTwilight' },
];

const QUALITY_OPTIONS: ReadonlyArray<{ id: GraphicsQualityPreset; labelKey: string }> = [
  { id: 'ultra', labelKey: 'sheets.qualityUltra' },
  { id: 'balanced', labelKey: 'sheets.qualityBalanced' },
  { id: 'battery', labelKey: 'sheets.qualityBattery' },
];

const CAMERA_OPTIONS: ReadonlyArray<{ id: CameraPreset; labelKey: string }> = [
  { id: 'street', labelKey: 'photo.presetStreet' },
  { id: 'diorama', labelKey: 'photo.presetDiorama' },
  { id: 'overview', labelKey: 'photo.presetOverview' },
];

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; labelKey: string }> = [
  { id: 'dark', labelKey: 'sheets.themeDark' },
  { id: 'light', labelKey: 'sheets.themeLight' },
];

const TEXT_SCALE_OPTIONS: ReadonlyArray<{ id: TextScale; labelKey: string }> = [
  { id: 'compact', labelKey: 'sheets.textScaleCompact' },
  { id: 'default', labelKey: 'sheets.textScaleDefault' },
  { id: 'large', labelKey: 'sheets.textScaleLarge' },
];

const SHEET_HEIGHT_OPTIONS: ReadonlyArray<{ id: SheetHeightMode; labelKey: string }> = [
  { id: 'peek', labelKey: 'sheets.sheetPeek' },
  { id: 'half', labelKey: 'sheets.sheetHalf' },
  { id: 'full', labelKey: 'sheets.sheetFull' },
];

const COLORBLIND_OPTIONS: ReadonlyArray<{ id: ColorblindMode; labelKey: string }> = [
  { id: 'standard', labelKey: 'sheets.cbStandard' },
  { id: 'deuteranopia', labelKey: 'sheets.cbDeuteranopia' },
  { id: 'protanopia', labelKey: 'sheets.cbProtanopia' },
  { id: 'tritanopia', labelKey: 'sheets.cbTritanopia' },
];

const LOCALE_OPTIONS: ReadonlyArray<{ id: SupportedLocale; labelKey: string }> = [
  { id: 'en-US', labelKey: 'sheets.languageEnUs' },
  { id: 'en-GB', labelKey: 'sheets.languageEnGb' },
  { id: 'en-XA', labelKey: 'sheets.languageEnXa' },
];

export function SettingsDrawer() {
  const { t, tip } = useI18n();
  const [activeTab, setActiveTab] = useState<SettingsTab>('display');
  const [listeningAction, setListeningAction] = useState<KeybindingAction | null>(null);
  const [confirmResetStep, setConfirmResetStep] = useState(false);

  const settings = useSimStore((s) => s.settings.settings);
  const updateSettings = useSimStore((s) => s.settings.updateSettings);
  const setLightingMood = useSimStore((s) => s.settings.setLightingMood);
  const setQualityPreset = useSimStore((s) => s.settings.setQualityPreset);
  const setCameraPreset = useSimStore((s) => s.settings.setCameraPreset);
  const setThemeMode = useSimStore((s) => s.settings.setThemeMode);
  const setColorblindMode = useSimStore((s) => s.settings.setColorblindMode);
  const setTextScale = useSimStore((s) => s.settings.setTextScale);
  const setSheetHeightMode = useSimStore((s) => s.settings.setSheetHeightMode);
  const setLocale = useSimStore((s) => s.settings.setLocale);
  const setConciseTipsMode = useSimStore((s) => s.settings.setConciseTipsMode);
  const rebindKeybinding = useSimStore((s) => s.settings.rebindKeybinding);
  const resetKeybindings = useSimStore((s) => s.settings.resetKeybindings);
  const toggleShowAllTabs = useSimStore((s) => s.settings.toggleShowAllTabs);
  const toggleMute = useSimStore((s) => s.settings.toggleMute);
  const setNotificationsEnabled = useSimStore((s) => s.settings.setNotificationsEnabled);
  const togglePhotoMode = useSimStore((s) => s.ui.togglePhotoMode);
  const openCloudSyncModal = useSimStore((s) => s.ui.openCloudSyncModal);
  const pushToast = useSimStore((s) => s.ui.pushToast);
  const resetColony = useSimStore((s) => s.resetColony);
  const cleanUnusedStorage = useSimStore((s) => s.meta.cleanUnusedStorage);
  const closeDrawer = useSimStore((s) => s.ui.closeDrawer);

  const [usage, setUsage] = useState<{ filesBytes: number; fileCount: number; thumbCount: number }>({
    filesBytes: 0,
    fileCount: 0,
    thumbCount: 0,
  });

  useEffect(() => {
    void getVaultStorageUsageBytes().then(setUsage);
  }, []);

  const wakeDiag = getWakeLockDiagnostics();

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(SETTINGS_TABS[(idx + 1) % SETTINGS_TABS.length]!.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(SETTINGS_TABS[(idx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length]!.id);
    }
  };

  return (
    <div className="space-y-4" data-testid="settings-drawer">
      {/* 5 WAI-ARIA Settings Tabs */}
      <div
        role="tablist"
        aria-label="Settings categories"
        className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-1.5"
      >
        {SETTINGS_TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <TactileButton
              key={tab.id}
              role="tab"
              aria-selected={selected}
              variant={selected ? 'primary' : 'ghost'}
              size="sm"
              data-testid={`settings-tab-${tab.id}`}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t(tab.labelKey)}</span>
            </TactileButton>
          );
        })}
      </div>

      {/* TAB 1: DISPLAY & LIGHTING */}
      {activeTab === 'display' && (
        <div role="tabpanel" aria-label={t('sheets.tabDisplay')} className="space-y-3">
          {/* Theme & Sheet Height & Show All Tabs */}
          <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--color-ink-secondary)]">
                  {t('sheets.themeLabel')}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {THEME_OPTIONS.map((opt) => (
                    <TactileButton
                      key={opt.id}
                      variant={settings.themeMode === opt.id ? 'primary' : 'secondary'}
                      size="sm"
                      data-testid={`settings-theme-${opt.id}`}
                      dataTip={tip('themeMode')}
                      onClick={() => setThemeMode(opt.id)}
                    >
                      <span>{t(opt.labelKey)}</span>
                    </TactileButton>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--color-ink-secondary)]">
                  {t('sheets.sheetHeightLabel')}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHEET_HEIGHT_OPTIONS.map((opt) => (
                    <TactileButton
                      key={opt.id}
                      variant={settings.sheetHeightMode === opt.id ? 'primary' : 'secondary'}
                      size="sm"
                      data-testid={`settings-sheet-${opt.id}`}
                      onClick={() => setSheetHeightMode(opt.id)}
                    >
                      <span>{t(opt.labelKey)}</span>
                    </TactileButton>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-3">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.showAllTabsLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.showAllTabsHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.showAllTabs ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.showAllTabs}
                dataTip={tip('showAllTabs')}
                onClick={() => toggleShowAllTabs()}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{settings.showAllTabs ? 'Shown' : 'Progressive'}</span>
              </TactileButton>
            </div>
          </div>

          {/* Lighting Mood, Quality Presets & VFX */}
          <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                <Sun className="h-4 w-4 text-[var(--color-accent-solar)]" />
                <span>{t('sheets.visualSectionTitle')}</span>
              </div>
              <TactileButton
                variant="primary"
                size="sm"
                data-testid="settings-photo-mode-btn"
                dataTip={tip('photoMode')}
                onClick={() => togglePhotoMode(true)}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t('sheets.launchPhotoMode')}</span>
              </TactileButton>
            </div>

            <div>
              <div className="mb-1.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.lightingMoodLabel')}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {LIGHTING_OPTIONS.map((opt) => (
                  <TactileButton
                    key={opt.id}
                    variant={settings.lightingMood === opt.id ? 'primary' : 'ghost'}
                    size="sm"
                    active={settings.lightingMood === opt.id}
                    data-testid={`settings-lighting-${opt.id}`}
                    dataTip={tip('lightingCycle')}
                    onClick={() => setLightingMood(opt.id)}
                  >
                    <span>{t(opt.labelKey)}</span>
                  </TactileButton>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.qualityPresetLabel')}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUALITY_OPTIONS.map((opt) => (
                  <TactileButton
                    key={opt.id}
                    variant={settings.qualityPreset === opt.id ? 'primary' : 'ghost'}
                    size="sm"
                    active={settings.qualityPreset === opt.id}
                    data-testid={`settings-quality-${opt.id}`}
                    dataTip={tip('qualityPreset')}
                    onClick={() => setQualityPreset(opt.id)}
                  >
                    <span>{t(opt.labelKey)}</span>
                  </TactileButton>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.cameraPresetLabel')}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {CAMERA_OPTIONS.map((opt) => (
                  <TactileButton
                    key={opt.id}
                    variant={settings.cameraPreset === opt.id ? 'primary' : 'ghost'}
                    size="sm"
                    active={settings.cameraPreset === opt.id}
                    onClick={() => setCameraPreset(opt.id)}
                  >
                    <span>{t(opt.labelKey)}</span>
                  </TactileButton>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <TactileButton
                variant={settings.rarityBeamsEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.rarityBeamsEnabled}
                dataTip={tip('rarityBeams')}
                onClick={() => updateSettings({ rarityBeamsEnabled: !settings.rarityBeamsEnabled })}
              >
                <span>
                  {t('sheets.rarityBeamsLabel')}: {settings.rarityBeamsEnabled ? 'On' : 'Off'}
                </span>
              </TactileButton>

              <TactileButton
                variant={settings.contactShadowsEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.contactShadowsEnabled}
                dataTip={tip('contactShadows')}
                onClick={() =>
                  updateSettings({ contactShadowsEnabled: !settings.contactShadowsEnabled })
                }
              >
                <span>
                  {t('sheets.contactShadowsLabel')}: {settings.contactShadowsEnabled ? 'On' : 'Off'}
                </span>
              </TactileButton>

              <TactileButton
                variant={settings.showFloatingNumbers ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.showFloatingNumbers}
                dataTip={tip('floatingNumbers')}
                onClick={() => updateSettings({ showFloatingNumbers: !settings.showFloatingNumbers })}
              >
                <span>
                  {t('sheets.floatingNumbersLabel')}:{' '}
                  {settings.showFloatingNumbers ? 'On' : 'Off'}
                </span>
              </TactileButton>

              <TactileButton
                variant={settings.ambientMotionEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.ambientMotionEnabled}
                dataTip={tip('ambientMotion')}
                onClick={() =>
                  updateSettings({ ambientMotionEnabled: !settings.ambientMotionEnabled })
                }
              >
                <span>
                  {t('sheets.ambientMotionLabel')}:{' '}
                  {settings.ambientMotionEnabled ? 'On' : 'Off'}
                </span>
              </TactileButton>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACCESSIBILITY & COLORBLIND SUITE */}
      {activeTab === 'accessibility' && (
        <div role="tabpanel" aria-label={t('sheets.tabAccessibility')} className="space-y-3">
          {/* Language & Region + Concise Tooltips */}
          <div className="space-y-2.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
              <Languages className="h-4 w-4 text-[var(--color-accent-solar)]" />
              <span>{t('sheets.languageLabel')}</span>
            </div>
            <p className="text-xs text-[var(--color-ink-secondary)]">
              {t('sheets.languageHelp')}
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {LOCALE_OPTIONS.map((opt) => (
                <TactileButton
                  key={opt.id}
                  variant={settings.locale === opt.id ? 'primary' : 'secondary'}
                  size="sm"
                  active={settings.locale === opt.id}
                  data-testid={`settings-locale-${opt.id}`}
                  dataTip={tip('languageSelect')}
                  onClick={() => {
                    setLocale(opt.id);
                    pushToast(t('notices.languageChanged'), 'success');
                  }}
                >
                  <span>{t(opt.labelKey)}</span>
                </TactileButton>
              ))}
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-2.5">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.conciseTipsLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.conciseTipsHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.conciseTipsMode ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.conciseTipsMode}
                data-testid="settings-concise-tips-toggle"
                dataTip={tip('conciseTipsToggle')}
                onClick={() => setConciseTipsMode(!settings.conciseTipsMode)}
              >
                <span>{settings.conciseTipsMode ? 'Concise' : 'Standard'}</span>
              </TactileButton>
            </div>
          </div>

          {/* Colorblind Palettes (Okabe-Ito) */}
          <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
              <Palette className="h-4 w-4 text-[var(--color-accent-cyan)]" />
              <span>{t('sheets.colorblindLabel')}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {COLORBLIND_OPTIONS.map((opt) => (
                <TactileButton
                  key={opt.id}
                  variant={settings.colorblindMode === opt.id ? 'primary' : 'secondary'}
                  size="sm"
                  active={settings.colorblindMode === opt.id}
                  data-testid={`settings-colorblind-${opt.id}`}
                  dataTip={tip('colorblindMode')}
                  onClick={() => setColorblindMode(opt.id)}
                >
                  <span>{t(opt.labelKey)}</span>
                </TactileButton>
              ))}
            </div>
          </div>

          {/* Text Scale */}
          <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
              {t('sheets.textScaleLabel')}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TEXT_SCALE_OPTIONS.map((opt) => (
                <TactileButton
                  key={opt.id}
                  variant={settings.textScale === opt.id ? 'primary' : 'secondary'}
                  size="sm"
                  data-testid={`settings-text-scale-${opt.id}`}
                  dataTip={tip('textScale')}
                  onClick={() => setTextScale(opt.id)}
                >
                  <span>{t(opt.labelKey)}</span>
                </TactileButton>
              ))}
            </div>
          </div>

          {/* High Contrast, Reduced Motion, Tooltips, Live Announcer */}
          <div className="space-y-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.highContrastLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.highContrastHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.highContrastMode ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.highContrastMode}
                data-testid="settings-high-contrast-toggle"
                dataTip={tip('highContrast')}
                onClick={() => updateSettings({ highContrastMode: !settings.highContrastMode })}
              >
                <span>{settings.highContrastMode ? 'High' : 'Standard'}</span>
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-2.5">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.reducedMotionLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.reducedMotionHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.reducedMotion ? 'bio' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.reducedMotion}
                onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{settings.reducedMotion ? 'Calm' : 'Standard'}</span>
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-2.5">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.tooltipsLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.tooltipsHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.tooltipsEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.tooltipsEnabled}
                dataTip={tip('tooltipsToggle')}
                onClick={() => updateSettings({ tooltipsEnabled: !settings.tooltipsEnabled })}
              >
                <span>{settings.tooltipsEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-2.5">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.announcerLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.announcerHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.screenReaderAnnouncerEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.screenReaderAnnouncerEnabled}
                dataTip={tip('liveAnnouncer')}
                onClick={() =>
                  updateSettings({
                    screenReaderAnnouncerEnabled: !settings.screenReaderAnnouncerEnabled,
                  })
                }
              >
                <span>{settings.screenReaderAnnouncerEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            <div className="grid grid-cols-1 gap-2 border-t border-[var(--color-border-subtle)] pt-2.5 sm:grid-cols-2">
              <TactileButton
                variant={settings.hitStopEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.hitStopEnabled}
                dataTip={tip('hitStop')}
                onClick={() => updateSettings({ hitStopEnabled: !settings.hitStopEnabled })}
              >
                <span>
                  {t('sheets.hitStopLabel')}: {settings.hitStopEnabled ? 'On' : 'Off'}
                </span>
              </TactileButton>

              <div className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] px-3 py-2 text-xs">
                <span>{t('sheets.shakeScaleLabel')}</span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  aria-label={t('sheets.shakeScaleLabel')}
                  value={settings.cameraShakeScale}
                  onChange={(e) => updateSettings({ cameraShakeScale: Number(e.target.value) })}
                  className="w-24 accent-[var(--color-accent-cyan)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CONTROLS & KEYBOARD REMAPPING */}
      {activeTab === 'controls' && (
        <div role="tabpanel" aria-label={t('sheets.tabControls')} className="space-y-3">
          <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <label className="block">
              <div className="flex justify-between text-xs text-[var(--color-ink-secondary)]">
                <span>{t('sheets.sensitivityLabel')}</span>
                <span className="font-numeric">{settings.cameraSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--color-accent-solar)]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-3">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.wakeLockLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.wakeLockHelp')}
                  {!wakeDiag.supported ? ' (Browser unsupported · safe no-op)' : ''}
                </p>
              </div>
              <TactileButton
                variant={settings.wakeLockEnabled ? 'bio' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.wakeLockEnabled}
                dataTip={tip('wakeLock')}
                onClick={() => {
                  const next = !settings.wakeLockEnabled;
                  updateSettings({ wakeLockEnabled: next });
                  void syncWakeLock(next);
                }}
              >
                <span>{settings.wakeLockEnabled ? 'Awake' : 'Auto'}</span>
              </TactileButton>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('sheets.shortcutsTitle')}
              </div>
              <TactileButton
                variant="secondary"
                size="sm"
                data-testid="settings-reset-keys-btn"
                dataTip={tip('resetKeybindings')}
                onClick={() => {
                  setListeningAction(null);
                  resetKeybindings();
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('sheets.resetDefaults')}</span>
              </TactileButton>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {KEYBINDING_LIST.map((item) => {
                const isListening = listeningAction === item.action;
                return (
                  <div
                    key={item.action}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-2.5 py-1.5"
                  >
                    <span className="truncate text-xs text-[var(--color-ink-primary)]">
                      {item.label}
                    </span>
                    <TactileButton
                      variant={isListening ? 'primary' : 'secondary'}
                      size="sm"
                      data-testid={`settings-keybind-${item.action}`}
                      onKeyDown={(e) => {
                        if (!isListening) return;
                        e.preventDefault();
                        e.stopPropagation();
                        rebindKeybinding(item.action, e.code);
                        setListeningAction(null);
                      }}
                      onClick={() =>
                        setListeningAction((cur) => (cur === item.action ? null : item.action))
                      }
                    >
                      <span className="font-numeric">
                        {isListening
                          ? t('sheets.pressAnyKey')
                          : formatKeyCode(settings.keybindings[item.action])}
                      </span>
                    </TactileButton>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIO & HAPTICS */}
      {activeTab === 'audio' && (
        <div role="tabpanel" aria-label={t('sheets.tabAudio')} className="space-y-3">
          <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('sheets.muteLabel')}
              </span>
              <TactileButton
                variant={settings.muted ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => toggleMute()}
              >
                {settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{settings.muted ? 'Muted' : 'Active'}</span>
              </TactileButton>
            </div>

            <label className="block">
              <div className="flex justify-between text-xs text-[var(--color-ink-secondary)]">
                <span>{t('sheets.volumeLabel')}</span>
                <span className="font-numeric">{Math.round(settings.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--color-accent-solar)]"
              />
            </label>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--color-border-subtle)] pt-3">
              <div>
                <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                  {t('sheets.hapticsLabel')}
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('sheets.hapticsHelp')}
                </p>
              </div>
              <TactileButton
                variant={settings.hapticsEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.hapticsEnabled}
                dataTip={tip('haptics')}
                onClick={() => updateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
              >
                <span>{settings.hapticsEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SAVES & DEV */}
      {activeTab === 'saves' && (
        <div role="tabpanel" aria-label={t('sheets.tabSaves')} className="space-y-3">
          {/* Optional $0 Firebase Spark Cloud Sync */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                <Cloud className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                <span>{t('cloudSync.title')}</span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                {settings.cloudAccountEmail
                  ? `Signed in: ${settings.cloudAccountEmail}`
                  : isCloudSyncConfigured()
                    ? t('cloudSync.subtitle')
                    : t('cloudSync.notConfiguredTitle')}
              </p>
            </div>
            <TactileButton
              variant="secondary"
              size="sm"
              data-testid="open-cloud-sync-btn"
              dataTip={tip('cloudSync')}
              onClick={() => openCloudSyncModal()}
            >
              <Cloud className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
              <span>{t('cloudSync.manageBtn')}</span>
            </TactileButton>
          </div>

          {/* Strictly Opt-In Local Notifications */}
          <div className="space-y-2.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                  <Bell className="h-4 w-4 text-[var(--color-accent-solar)]" />
                  <span>{t('reminders.title')}</span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                  {t('reminders.subtitle')}
                </p>
              </div>
              <TactileButton
                variant={settings.notificationsEnabled ? 'primary' : 'secondary'}
                size="sm"
                role="switch"
                aria-checked={settings.notificationsEnabled}
                data-testid="settings-reminders-toggle"
                dataTip={tip('remindersToggle')}
                onClick={() => void setNotificationsEnabled(!settings.notificationsEnabled)}
              >
                <span>{settings.notificationsEnabled ? 'On' : 'Off'}</span>
              </TactileButton>
            </div>

            {settings.notificationsEnabled && (
              <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-2.5">
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <TactileButton
                    variant={settings.notifyOnExpedition ? 'primary' : 'secondary'}
                    size="sm"
                    role="switch"
                    aria-checked={settings.notifyOnExpedition}
                    dataTip={tip('remindersExpedition')}
                    onClick={() =>
                      updateSettings({ notifyOnExpedition: !settings.notifyOnExpedition })
                    }
                  >
                    <span>{t('reminders.expeditionLabel')}</span>
                  </TactileButton>
                  <TactileButton
                    variant={settings.notifyOnRefiner ? 'primary' : 'secondary'}
                    size="sm"
                    role="switch"
                    aria-checked={settings.notifyOnRefiner}
                    dataTip={tip('remindersRefiner')}
                    onClick={() => updateSettings({ notifyOnRefiner: !settings.notifyOnRefiner })}
                  >
                    <span>{t('reminders.refinerLabel')}</span>
                  </TactileButton>
                  <TactileButton
                    variant={settings.notifyOnOfflineCap ? 'primary' : 'secondary'}
                    size="sm"
                    role="switch"
                    aria-checked={settings.notifyOnOfflineCap}
                    dataTip={tip('remindersOfflineCap')}
                    onClick={() =>
                      updateSettings({ notifyOnOfflineCap: !settings.notifyOnOfflineCap })
                    }
                  >
                    <span>{t('reminders.offlineCapLabel')}</span>
                  </TactileButton>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <TactileButton
                    variant="ghost"
                    size="sm"
                    data-testid="settings-reminders-test-btn"
                    onClick={() => {
                      void scheduleExpeditionNotification({
                        title: 'Colony reminder active',
                        body: 'Opt-in expedition and refiner reminders are armed.',
                        delaySec: 15,
                        enabled: true,
                        categoryEnabled: true,
                      });
                      pushToast('Scheduled opt-in reminder test (ID 1001)', 'success');
                    }}
                  >
                    <span>{t('reminders.testBtn')}</span>
                  </TactileButton>
                  <TactileButton
                    variant="ghost"
                    size="sm"
                    data-testid="settings-reminders-clear-btn"
                    onClick={() => {
                      void cancelAllColonyNotifications();
                      pushToast(MICROCOPY.notices.remindersDisabled, 'neutral');
                    }}
                  >
                    <span>{t('reminders.cancelAllBtn')}</span>
                  </TactileButton>
                </div>
              </div>
            )}
          </div>

          {/* Platform & Android 16 Packaging Strip */}
          <div
            data-testid="settings-platform-strip"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2 font-semibold text-[var(--color-ink-primary)]">
              <Smartphone className="h-4 w-4 text-[var(--color-accent-bio)]" />
              <span>
                {getPlatformKind() === 'android'
                  ? t('platform.androidBadge')
                  : t('platform.webBadge')}
              </span>
            </div>
            <span className="text-[11px] text-[var(--color-ink-secondary)]">
              {getPlayBillingStatus().enabled
                ? `Play Billing ${getPlayBillingStatus().targetLibraryVersion}`
                : t('platform.billingNote')}
            </span>
          </div>

          {/* Quick Pseudo-Locale Layout Test Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                <Globe2 className="h-4 w-4 text-[var(--color-accent-cyan)]" />
                <span>{t('sheets.pseudoLocaleToggle')}</span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.pseudoLocaleHelp')}
              </p>
            </div>
            <TactileButton
              variant={settings.locale === 'en-XA' ? 'primary' : 'secondary'}
              size="sm"
              role="switch"
              aria-checked={settings.locale === 'en-XA'}
              data-testid="settings-pseudo-toggle"
              dataTip={tip('languageSelect')}
              onClick={() => setLocale(settings.locale === 'en-XA' ? 'en-US' : 'en-XA')}
            >
              <span>{settings.locale === 'en-XA' ? 'en-XA On' : 'en-US'}</span>
            </TactileButton>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div>
              <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('sheets.legalTitle')}
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.legalSubtitle')}
              </p>
            </div>
            <TactileButton
              variant="secondary"
              size="sm"
              data-testid="open-credits-legal-btn"
              dataTip={tip('legalTab')}
              onClick={() => useSimStore.getState().ui.openDrawer('legal')}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
              <span>{t('sheets.openLegal')}</span>
            </TactileButton>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div>
              <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('sheets.cleanUnusedLabel')}
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                {(usage.filesBytes / (1024 * 1024)).toFixed(2)} MB across {usage.fileCount} files ·{' '}
                {usage.thumbCount} thumbs
              </p>
            </div>
            <TactileButton
              variant="secondary"
              size="sm"
              data-testid="clean-unused-btn"
              dataTip={tip('cleanUnused')}
              onClick={() => {
                void cleanUnusedStorage().then(() => getVaultStorageUsageBytes().then(setUsage));
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('sheets.cleanUnusedBtn')}</span>
            </TactileButton>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5">
            <div>
              <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('sheets.confirmResetLabel')}
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                {t('sheets.confirmResetHelp')}
              </p>
            </div>
            <TactileButton
              variant={settings.confirmDestructiveActions ? 'primary' : 'secondary'}
              size="sm"
              role="switch"
              aria-checked={settings.confirmDestructiveActions}
              onClick={() =>
                updateSettings({
                  confirmDestructiveActions: !settings.confirmDestructiveActions,
                })
              }
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>{settings.confirmDestructiveActions ? 'Protected' : '1-Tap'}</span>
            </TactileButton>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3">
            <span className="text-xs text-[var(--color-ink-muted)]">
              Start fresh on this world seed
            </span>
            {confirmResetStep ? (
              <div className="flex items-center gap-2">
                <TactileButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmResetStep(false)}
                >
                  <span>{t('hud.cancelAction')}</span>
                </TactileButton>
                <TactileButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmResetStep(false);
                    resetColony();
                    closeDrawer();
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Confirm reset</span>
                </TactileButton>
              </div>
            ) : (
              <TactileButton
                variant="danger"
                size="sm"
                onClick={() => {
                  if (settings.confirmDestructiveActions) {
                    setConfirmResetStep(true);
                  } else {
                    resetColony();
                    closeDrawer();
                  }
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('sheets.resetColony')}</span>
              </TactileButton>
            )}
          </div>
        </div>
      )}

      {/* Persistent Quick Dev QA Launcher (always accessible cleanly in 1 tap from Settings) */}
      <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
        <div>
          <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
            {t('qa.title')}
          </div>
          <p className="text-[11px] text-[var(--color-ink-secondary)]">
            {t('qa.subtitle')}
          </p>
        </div>
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="open-dev-qa-btn"
          dataTip={tip('qaTab')}
          onClick={() => useSimStore.getState().ui.openDrawer('qa')}
        >
          <span>{t('sheets.openQa')}</span>
        </TactileButton>
      </div>
    </div>
  );
}
