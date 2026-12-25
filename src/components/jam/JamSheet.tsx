/**
 * Everything about a Jam that is not the player or the queue: starting one,
 * joining, inviting, and who is in it (#90).
 */
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/components/Icon';
import { JamAvatar } from '@/components/jam/JamAvatars';
import { JamQr } from '@/components/jam/JamQr';
import { SheetModal } from '@/components/SheetModal';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { CODE_LENGTH, type JamAdd, type JamControl, jamLink, type JamMember, listeners, readCode } from '@/lib/jam';
import { pushOnce } from '@/lib/pushOnce';
import { useAuthStore } from '@/store/auth';
import { DELAY_MAX, jamName, type JamOptions, useJam } from '@/store/jam';
import { useJamSheet } from '@/store/jamSheet';
import { colors, fontSize, radius, spacing, themed, tracking, useTheme } from '@/theme';

type Close = (after?: () => void) => void;

export function JamSheet() {
  useTheme();
  const page = useJamSheet((s) => s.page);
  const closed = useJamSheet((s) => s.close);
  // The Jam ended with its sheet open: there is nothing left to show there.
  const role = useJam((s) => s.role);
  const gone = role === 'off' && page !== null && page !== 'start' && page !== 'join';
  useEffect(() => {
    if (gone) closed();
  }, [gone, closed]);
  // Scrolled down, a pull scrolls back up instead of closing the sheet.
  const [scrolled, setScrolled] = useState<typeof page>(null);
  const onTop = (atTop: boolean) => setScrolled(atTop ? null : page);
  return (
    <SheetModal
      visible={page !== null && !gone}
      panEnabled={scrolled !== page}
      onClosed={() => {
        setScrolled(null);
        closed();
      }}
    >
      {(close) => (
        <Lifted key={page} onTop={onTop}>
          {page === 'start' ? <Start /> : null}
          {page === 'join' ? <Join close={close} /> : null}
          {page === 'invite' ? <Invite /> : null}
          {page === 'people' ? <People close={close} onTop={onTop} /> : null}
          {page === 'rules' ? <Rules /> : null}
          {page === 'delay' ? <Delay /> : null}
          {page === 'end' ? <End close={close} /> : null}
        </Lifted>
      )}
    </SheetModal>
  );
}

type OnTop = (atTop: boolean) => void;

/** What the screen leaves for a sheet, short of its handle and margins. */
function useRoom(): number {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return height - insets.top - insets.bottom - 56;
}

/** Raised over the keyboard, which a Modal does not do on its own on Android,
 *  and scrolled where it does not fit: a phone on its side. */
function Lifted({ children, onTop }: { children: React.ReactNode; onTop: OnTop }) {
  const room = useRoom();
  const [up, setUp] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setUp(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setUp(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return (
    <View style={{ paddingBottom: up }}>
      <ScrollView
        style={{ maxHeight: Math.max(140, room - up) }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => onTop(e.nativeEvent.contentOffset.y <= 0)}
      >
        {children}
      </ScrollView>
    </View>
  );
}

function Button({
  label,
  icon,
  onPress,
  kind = 'main',
  busy,
  disabled,
}: {
  label: string;
  icon?: keyof typeof Icon.glyphMap;
  onPress: () => void;
  kind?: 'main' | 'second' | 'danger';
  busy?: boolean;
  disabled?: boolean;
}) {
  const ink = kind === 'main' ? colors.onAccent : kind === 'danger' ? '#fff' : colors.text;
  const back = kind === 'main' ? colors.accent : kind === 'danger' ? colors.danger : colors.surfaceHighlight;
  return (
    <Pressable
      style={({ pressed }) => [styles.button, { backgroundColor: back }, (pressed || disabled) && { opacity: 0.6 }]}
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : icon ? <Icon name={icon} size={20} color={ink} /> : null}
      <Text style={[styles.buttonText, { color: ink }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.choice}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              style={[styles.chip, on && { backgroundColor: colors.accent }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
            >
              <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Whether this phone sounds, or is there to add and vote. */
function Sound({ remote, onChange }: { remote: boolean; onChange: (remote: boolean) => void }) {
  const t = useT();
  return (
    <>
      <Choice<'here' | 'remote'>
        label={t('On this phone')}
        value={remote ? 'remote' : 'here'}
        onChange={(v) => onChange(v === 'remote')}
        options={[
          { value: 'here', label: t('Listen here') },
          { value: 'remote', label: t('Remote only') },
        ]}
      />
      {remote ? (
        <Text style={[styles.hint, { marginTop: spacing.sm }]}>
          {t('Add songs and vote without playing them on this phone.')}
        </Text>
      ) : null}
    </>
  );
}

function RuleList({ value, onChange }: { value: JamOptions; onChange: (v: Partial<JamOptions>) => void }) {
  const t = useT();
  return (
    <>
      <Choice<JamAdd>
        label={t('Who can add songs')}
        value={value.add}
        onChange={(add) => onChange({ add })}
        options={[
          { value: 'all', label: t('Everyone') },
          { value: 'ask', label: t('I approve them') },
          { value: 'me', label: t('Only me') },
        ]}
      />
      <Choice<JamControl>
        label={t('Who can skip and pause')}
        value={value.ctl}
        onChange={(ctl) => onChange({ ctl })}
        options={[
          { value: 'me', label: t('Only me') },
          { value: 'all', label: t('Everyone') },
        ]}
      />
      <Pressable
        style={styles.toggle}
        accessibilityRole="switch"
        accessibilityState={{ checked: value.open }}
        onPress={() => onChange({ open: !value.open })}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{t('Show it on this server')}</Text>
          <Text style={styles.hint}>{t('People here can join without a code')}</Text>
        </View>
        <Switch
          value={value.open}
          onValueChange={(open) => onChange({ open })}
          trackColor={{ false: colors.control, true: colors.accent }}
          thumbColor={value.open ? colors.knobOn : colors.knob}
        />
      </Pressable>
    </>
  );
}

function Start() {
  const t = useT();
  const [options, setOptions] = useState(useJam.getState().options);
  const busy = useJam((s) => s.busy);
  const open = useJamSheet((s) => s.open);
  return (
    <>
      <Text style={styles.title}>{t('Start a Jam')}</Text>
      <Text style={styles.hint}>
        {t('Everyone hears the same song at the same time, each on their own phone.')}
      </Text>
      <RuleList value={options} onChange={(v) => setOptions((o) => ({ ...o, ...v }))} />
      <View style={styles.stack}>
        <Button
          label={t('Start Jam')}
          icon="people-outline"
          busy={busy}
          onPress={() => {
            haptic('light');
            void useJam
              .getState()
              .start(options)
              .then((ok) => ok && open('invite'));
          }}
        />
        <Button label={t('Join with a code')} icon="link-outline" kind="second" disabled={busy} onPress={() => open('join')} />
      </View>
    </>
  );
}

function Rules() {
  const t = useT();
  const options = useJam((s) => s.options);
  return (
    <>
      <Text style={styles.title}>{t('Jam settings')}</Text>
      <RuleList value={options} onChange={useJam.getState().setOptions} />
    </>
  );
}

const signed = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms)} ms`;

function Delay() {
  const t = useT();
  const ms = useJam((s) => s.delayMs);
  const setDelay = useJam((s) => s.setDelay);
  const step = (by: number) => (
    <Pressable
      key={by}
      style={({ pressed }) => [styles.step, (pressed || Math.abs(ms + by) > DELAY_MAX) && { opacity: 0.6 }]}
      disabled={Math.abs(ms + by) > DELAY_MAX}
      accessibilityRole="button"
      accessibilityLabel={signed(by)}
      onPress={() => {
        haptic('light');
        setDelay(ms + by);
      }}
    >
      <Text style={styles.stepText}>{signed(by).replace(' ms', '')}</Text>
    </Pressable>
  );
  return (
    <>
      <Text style={styles.title}>{t('Speaker delay')}</Text>
      <Text style={styles.hint}>
        {t('Bluetooth speakers sound a little late. If this phone is behind the others, add until they match.')}
      </Text>
      <Text style={styles.delay} accessibilityLiveRegion="polite">
        {signed(ms)}
      </Text>
      <View style={styles.steps}>{[-50, -10, 10, 50].map(step)}</View>
      <View style={styles.stack}>
        <Button label={t('No delay')} kind="second" disabled={ms === 0} onPress={() => setDelay(0)} />
      </View>
    </>
  );
}

function End({ close }: { close: Close }) {
  const t = useT();
  const count = useJam((s) => listeners(s.state?.members));
  return (
    <>
      <Text style={styles.title}>{t('End the Jam?')}</Text>
      {count > 1 ? (
        <Text style={styles.hint}>{t('{count} people are listening. It can go on without you.', { count })}</Text>
      ) : null}
      <View style={styles.stack}>
        {count > 1 ? (
          <Button
            label={t('Leave, the others go on')}
            onPress={() => {
              close();
              void useJam.getState().passOn();
            }}
          />
        ) : null}
        <Button
          label={t('End it for everybody')}
          kind="danger"
          onPress={() => {
            close();
            void useJam.getState().leave();
          }}
        />
        <Button label={t('Cancel')} kind="second" onPress={() => close()} />
      </View>
    </>
  );
}

function Join({ close }: { close: Close }) {
  const t = useT();
  const given = useJamSheet((s) => s.code);
  const [text, setText] = useState(given);
  const [error, setError] = useState<string | null>(null);
  const [remote, setRemote] = useState(false);
  const busy = useJam((s) => s.busy);
  const join = (typed: string) => {
    const code = readCode(typed);
    if (!code) return setError(t('A code has {count} letters and numbers', { count: CODE_LENGTH }));
    setError(null);
    Keyboard.dismiss();
    haptic('light');
    void useJam
      .getState()
      .join(code, remote)
      .then((problem) => {
        if (problem) setError(problem);
        else if (useJam.getState().role !== 'off') close(() => pushOnce('/player'));
      });
  };
  return (
    <>
      <Text style={styles.title}>{t('Join a Jam')}</Text>
      <Text style={styles.hint}>
        {t('Ask for the code, or open the link you were sent. It has to be on the same server as you.')}
      </Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={(v) => {
          setError(null);
          // A pasted link is cut down to its code.
          const code = readCode(v);
          setText((code ?? v.replace(/\s/g, '').toUpperCase()).slice(0, code ? CODE_LENGTH : 40));
        }}
        autoFocus={!given}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="K7P4"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('Code')}
        returnKeyType="go"
        onSubmitEditing={() => join(text)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Sound remote={remote} onChange={setRemote} />
      <View style={styles.stack}>
        <Button label={t('Join')} icon="people-outline" busy={busy} disabled={!readCode(text)} onPress={() => join(text)} />
      </View>
    </>
  );
}

function Invite() {
  const t = useT();
  const code = useJam((s) => s.code);
  const key = useJam((s) => s.key);
  const members = useJam((s) => s.state?.members);
  const others = (members ?? []).filter((m) => m.key !== key);
  const last = others[others.length - 1];
  return (
    <>
      <Text style={[styles.title, styles.centred]}>{t('Invite to the Jam')}</Text>
      <View style={styles.qr}>
        <JamQr text={jamLink(code)} size={210} />
      </View>
      <View style={styles.code} accessible accessibilityLabel={[...code].join(' ')}>
        {[...code].map((c, i) => (
          <View key={i} style={styles.letter}>
            <Text style={styles.letterText}>{c}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.hint, styles.centred]}>
        {t('Scan it, type the code or open the link, with an account on this server.')}
      </Text>
      <View style={styles.stack}>
        <Button
          label={t('Share link')}
          icon="share-social-outline"
          onPress={() =>
            void Share.share({
              message: t('Join my Jam on Resonus with the code {code}: {link}', { code, link: jamLink(code) }),
            }).catch(() => {})
          }
        />
      </View>
      {last ? (
        <View style={styles.joined}>
          <JamAvatar user={last.user} among={members!.map((m) => m.user)} size={32} />
          <Text style={styles.joinedText}>{t('{name} is in', { name: jamName(last.user) })}</Text>
        </View>
      ) : null}
    </>
  );
}

function People({ close, onTop }: { close: Close; onTop: OnTop }) {
  const t = useT();
  const room = useRoom();
  const { role, state, key } = useJam();
  const open = useJamSheet((s) => s.open);
  const [chosen, setChosen] = useState<string | null>(null);
  const username = useAuthStore((s) => s.auth?.username);
  const delayMs = useJam((s) => s.delayMs);
  const remote = useJam((s) => s.remote);
  if (!state) return null;
  const members = state.members;
  const sub = (m: JamMember) => {
    if (m.key === state.lead) return t('Leading');
    if (m.remote) return t('Remote only');
    if (m.paused) return t('Paused');
    return t('Listening');
  };
  return (
    <>
      <Text style={styles.title}>{t('{count} listening', { count: listeners(members) })}</Text>
      <ScrollView
        // Half a row at the end, which is what says there are more.
        style={{ maxHeight: Math.max(110, Math.min(368, room - 214)) }}
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={(e) => onTop(e.nativeEvent.contentOffset.y <= 0)}
      >
        {members.map((m) => {
          const self = m.key === key;
          const lead = m.key === state.lead;
          return (
            <View key={m.key}>
              <Pressable
                style={styles.person}
                disabled={self || role !== 'lead'}
                accessibilityRole={self || role !== 'lead' ? undefined : 'button'}
                onPress={() => setChosen(chosen === m.key ? null : m.key)}
              >
                <JamAvatar user={m.user} among={members.map((x) => x.user)} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.label} numberOfLines={1}>
                    {self ? t('You') : jamName(m.user)}
                  </Text>
                  <Text style={styles.hint}>{sub(m)}</Text>
                </View>
                {lead ? <Icon name="headset-outline" size={22} color={colors.accent} /> : null}
                {!self && role === 'lead' ? (
                  <Icon name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
                ) : null}
              </Pressable>
              {chosen === m.key && role === 'lead' ? (
                <View style={styles.actions}>
                  {m.remote ? null : (
                    <Pressable
                      style={styles.action}
                      accessibilityRole="button"
                      onPress={() => {
                        close();
                        void useJam.getState().handOver(m.key);
                      }}
                    >
                      <Icon name="headset-outline" size={20} color={colors.text} />
                      <Text style={styles.actionText}>{t('Let {name} lead', { name: jamName(m.user) })}</Text>
                    </Pressable>
                  )}
                  {m.user !== username ? (
                    <Pressable
                      style={styles.action}
                      accessibilityRole="button"
                      onPress={() => {
                        setChosen(null);
                        useJam.getState().remove(m.user);
                      }}
                    >
                      <Icon name="close" size={20} color={colors.text} />
                      <Text style={styles.actionText}>{t('Remove from the Jam')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      {role === 'lead' ? (
        <Pressable style={styles.action} accessibilityRole="button" onPress={() => open('rules')}>
          <Icon name="settings-outline" size={20} color={colors.text} />
          <Text style={styles.actionText}>{t('Jam settings')}</Text>
        </Pressable>
      ) : null}
      {role === 'guest' ? (
        <Sound remote={remote} onChange={(on) => useJam.getState().setRemote(on)} />
      ) : null}
      {remote ? null : (
        <Pressable style={styles.action} accessibilityRole="button" onPress={() => open('delay')}>
          <Icon name="bluetooth" size={20} color={colors.text} />
          <Text style={[styles.actionText, { flex: 1 }]}>{t('Speaker delay')}</Text>
          {delayMs !== 0 ? <Text style={styles.hint}>{signed(delayMs)}</Text> : null}
        </Pressable>
      )}
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <Button label={t('Invite')} icon="people-outline" kind="second" onPress={() => open('invite')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={role === 'lead' ? t('End Jam') : t('Leave')}
            kind="danger"
            onPress={() => {
              // One tap must not take the music from everybody.
              if (role === 'lead' && members.length > 1) return open('end');
              close();
              void useJam.getState().leave();
            }}
          />
        </View>
      </View>
    </>
  );
}

const styles = themed((colors) => ({
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '500', letterSpacing: tracking.heading, marginBottom: spacing.xs },
  centred: { textAlign: 'center' },
  hint: { color: colors.textSecondary, fontSize: fontSize.sm },
  label: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  choice: { marginTop: spacing.lg, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  chipText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg },
  stack: { marginTop: spacing.xl, gap: spacing.md },
  button: {
    height: 48,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  buttonText: { fontSize: fontSize.md, fontWeight: '500', flexShrink: 1 },
  input: {
    marginTop: spacing.lg,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: '500',
    letterSpacing: 8,
    textAlign: 'center',
  },
  error: { color: colors.danger, fontSize: fontSize.sm, marginTop: spacing.sm, textAlign: 'center' },
  qr: { alignItems: 'center', marginVertical: spacing.lg },
  code: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.md },
  letter: {
    width: 48,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { color: colors.text, fontSize: 28, fontWeight: '500' },
  joined: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg },
  joinedText: { color: colors.text, fontSize: fontSize.md },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  actions: { marginLeft: 40 + spacing.md },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  actionText: { color: colors.text, fontSize: fontSize.md },
  delay: { color: colors.text, fontSize: 40, fontWeight: '500', textAlign: 'center', marginVertical: spacing.lg },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: {
    flex: 1,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  pair: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
}));
