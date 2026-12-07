/** Settings › About: version, repository, report bugs, community, and the one
 *  action that reaches every setting there is. */
import Constants from 'expo-constants';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import { WhatsNewSheet } from '@/components/WhatsNewSheet';
import {
  Field,
  SettingRow,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  settingsStyles,
  SwitchList,
} from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { fullReport } from '@/lib/diagnosticsReport';
import { SELF_UPDATES } from '@/lib/distribution';
import { queryClient } from '@/lib/query';
import { pickSettingsFile, shareSettingsFile } from '@/lib/settingsFile';
import { fetchWhatsNew, type WhatsNew } from '@/lib/whatsNew';
import { sampleWhatsNew } from '@/lib/whatsNewSample';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { useUpdate } from '@/store/update';
import { spacing, themed, useTheme } from '@/theme';

const REPO_URL = 'https://github.com/juananzzz/resonus';
/**
 * The bug form itself, not the page that asks which kind of issue this is:
 * whoever pressed a button called "Report a bug" has already answered that.
 *
 * The version goes in with it. It is the one required field of the form, the
 * app is the only one here who knows the answer, and a report that arrives
 * with the wrong one costs a round trip to find out it was fixed two releases
 * ago. `version` is the field's `id` in `.github/ISSUE_TEMPLATE/bug_report.yml`:
 * renaming it there quietly stops filling it in here.
 */
function bugReportUrl(version: string | undefined): string {
  const form = `${REPO_URL}/issues/new?template=bug_report.yml`;
  return version ? `${form}&version=${encodeURIComponent(version)}` : form;
}
/**
 * The FAQ is a page on GitHub and not a screen in here on purpose: what gets
 * asked most is what changes most (the car, casting, offline), and an answer
 * written into the app is frozen until the next APK reaches everybody. Linking
 * to `main` means the answer somebody reads today is the one written this
 * morning.
 *
 * Its headings are anchors (`#android-auto`), so this can grow into links from
 * the screen each question is about rather than only this one.
 */
const FAQ_URL = `${REPO_URL}/blob/main/docs/FAQ.md`;
const DISCORD_URL = 'https://discord.gg/pecE8MTPVr';
const KOFI_URL = 'https://ko-fi.com/juananzzz';

export default function AboutSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();
  // Five taps on the version open Diagnostics. It exists for chasing a report
  // with someone, so it is not worth a row of its own that everybody else has
  // to scroll past.
  const taps = useRef(0);
  const screensOpen = useRootNavigationState()?.routes?.length;
  const version = Constants.expoConfig?.version;
  // This version's news, as the update prompt showed it before the download.
  // Without any (no network, or a release with none) the releases page.
  const [news, setNews] = useState<WhatsNew | null>(null);
  const [loadingNews, setLoadingNews] = useState(false);
  async function openNews() {
    if (!version || loadingNews) return;
    setLoadingNews(true);
    const found = await queryClient
      .fetchQuery({ queryKey: ['whatsNew', version], queryFn: () => fetchWhatsNew(version), staleTime: Infinity })
      .catch(() => null);
    setLoadingNews(false);
    // A development build is not a release: the cards being written stand in.
    const shown = found ?? (__DEV__ ? sampleWhatsNew() : null);
    if (shown) setNews(shown);
    else void Linking.openURL(`${REPO_URL}/releases`);
  }
  const diagnostics = useSettings((s) => s.diagnostics);
  const setDiagnostics = useSettings((s) => s.setDiagnostics);
  const updateCheck = useSettings((s) => s.updateCheck);
  const setUpdateCheck = useSettings((s) => s.setUpdateCheck);
  // The prompt itself is global (`UpdatePrompt`): this only starts the check
  // and reports the one answer that has nowhere else to appear.
  const check = useUpdate((s) => s.check);
  const checking = useUpdate((s) => s.checking);
  // Restoring every setting used to be a row in the Settings index, in among
  // the categories and looking like one of them, a tap away from the button
  // that puts the app in offline mode. It reaches everything, it is done once
  // if ever, and it belongs with the app itself rather than with any of the
  // categories it would undo, which is what put it here.
  const resetToDefaults = useSettings((s) => s.resetToDefaults);
  const toast = useToast((s) => s.show);
  const [confirmReset, setConfirmReset] = useState(false);
  const importSettings = useSettings((s) => s.importSettings);
  // What a picked file holds, waiting on the confirmation.
  const [pending, setPending] = useState<Record<string, unknown> | null>(null);

  return (
    <SettingsPage title={t('About::app')}>
      <SettingsScroll>
        <SettingsGroup>
          <Pressable
            onPress={() => {
              taps.current += 1;
              if (taps.current < 5) return;
              taps.current = 0;
              router.push('/settings/diagnostics');
            }}
          >
            <Field label={t('Version')} value={`Resonus v${version ?? '?'}`} />
          </Pressable>
          <SettingRow
            icon="sparkles-outline"
            label={t("What's new")}
            onPress={() => void openNews()}
          />
        </SettingsGroup>
        {/* Everything in Help leaves the app. Above the bug report because
            half of what arrives there is a question, and this is where the
            answer already is. Ko-fi last and never in the way: the app asks
            for nothing to work, and this is the one place where it is fair to
            mention that somebody is paying for the time it takes. */}
        <Text style={settingsStyles.sectionTitle}>{t('Help')}</Text>
        <SettingsGroup>
          <SettingRow
            icon="help-circle-outline"
            label={t('FAQ')}
            onPress={() => Linking.openURL(FAQ_URL)}
          />
          <SettingRow
            icon="logo-github"
            label="GitHub"
            description="juananzzz/resonus"
            onPress={() => Linking.openURL(REPO_URL)}
          />
          <SettingRow
            icon="bug-outline"
            label={t('Report a bug')}
            onPress={() => Linking.openURL(bugReportUrl(version))}
          />
          <SettingRow
            icon="logo-discord"
            label="Discord"
            onPress={() => Linking.openURL(DISCORD_URL)}
          />
          <SettingRow
            icon="cafe-outline"
            label={t('Support Resonus')}
            onPress={() => Linking.openURL(KOFI_URL)}
          />
        </SettingsGroup>

        {/* Asking now beside the switch that asks by itself: the switch reads
            as the automatic version of the button above it. */}
        {SELF_UPDATES ? (
          <>
            <Text style={settingsStyles.sectionTitle}>{t('Updates')}</Text>
            <SettingsGroup>
              <SettingRow
                icon={checking ? 'hourglass-outline' : 'cloud-download-outline'}
                label={t('Check for updates')}
                onPress={() => {
                  if (checking) return;
                  void check(true).then(({ ok, release }) => {
                    // An update opens the prompt and speaks for itself. The other two
                    // answers have nowhere else to appear, and they are different
                    // answers: "nothing newer" is not "could not look".
                    if (!ok) toast(t("Couldn't check for updates"));
                    else if (!release) toast(t("You're on the latest version"));
                  });
                }}
              />
              <SwitchList
                options={[
                  { label: t('Check for updates automatically'), value: updateCheck, onChange: setUpdateCheck },
                ]}
              />
            </SettingsGroup>
          </>
        ) : null}

        {/* What somebody being helped with a problem is asked for, under its
            own heading rather than among the links. The report is what gets
            pasted into a bug; measuring is turned on when somebody is walked
            through a slowdown, and has to be as easy to turn back off, so it
            stays out here and not behind the five taps of the screen it feeds. */}
        <Text style={settingsStyles.sectionTitle}>{t('Diagnostics')}</Text>
        <SettingsGroup>
          <SettingRow
            icon="document-text-outline"
            label={t('Share diagnostic report')}
            onPress={() => void Share.share({ message: fullReport(screensOpen) })}
          />
          <SwitchList
            options={[{ label: t('Measure performance'), value: diagnostics, onChange: setDiagnostics }]}
          />
        </SettingsGroup>

        {/* Importing replaces every setting, and asks first. */}
        <Text style={settingsStyles.sectionTitle}>{t('Your settings')}</Text>
        <SettingsGroup>
          <SettingRow
            icon="share-outline"
            label={t('Export settings')}
            onPress={() => {
              shareSettingsFile()
                .then((ok) => {
                  if (!ok) toast(t("Couldn't export the settings"));
                })
                .catch(() => toast(t("Couldn't export the settings")));
            }}
          />
          <SettingRow
            icon="download-outline"
            label={t('Import settings')}
            onPress={() => {
              pickSettingsFile()
                .then((settings) => {
                  if (settings) setPending(settings);
                })
                .catch(() => toast(t("Couldn't read this settings file")));
            }}
          />
        </SettingsGroup>

        {/* Apart from everything else, last, and the only thing here that
            changes something and cannot be taken back: marked in the red the
            app uses for deleting, with a line saying what it does, and the
            confirmation it always had. */}
        <View style={styles.danger}>
          <SettingRow
            icon="arrow-undo-outline"
            label={t('Restore default settings')}
            description={t('Every setting back to how a new install has it. Your language and accounts stay.')}
            destructive
            onPress={() => setConfirmReset(true)}
          />
        </View>
      </SettingsScroll>

      <Dialog
        visible={confirmReset}
        title={t('Restore default settings')}
        message={t('Your preferences will go back to their defaults. Your language stays.')}
        confirmLabel={t('Restore')}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          resetToDefaults();
          toast(t('Settings restored'));
        }}
      />
      <Dialog
        visible={pending !== null}
        title={t('Import settings')}
        message={t('Your preferences will be replaced by the ones in the file. Your language and accounts stay.')}
        confirmLabel={t('Import')}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) importSettings(pending);
          setPending(null);
          toast(t('Settings imported'));
        }}
      />
      <WhatsNewSheet visible={!!news} news={news} mode="view" onClose={() => setNews(null)} />
    </SettingsPage>
  );
}

const styles = themed(() => ({
  // A step further down than the gap between sections: apart from the rest.
  danger: { marginTop: spacing.xl },
}));
