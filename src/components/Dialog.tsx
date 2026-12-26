/**
 * The app's question: a title, a message or a text field, and an answer.
 * Used to create and rename (with a field) and to confirm what downloads,
 * removes or stops something (without).
 *
 * It rises from the bottom like the menus (`SheetModal`), so it slides,
 * drags away and sits on the same surface as they do, and the answer is under
 * the thumb: a full-width pill in the accent (red when it takes something
 * away), Cancel in grey under it.
 *
 * Callers keep driving it with `visible`: opening follows it, and when they
 * turn it off the sheet slides out first. Closing it by swiping or tapping
 * outside is a Cancel.
 */
import Icon from '@/components/Icon';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { SheetModal } from '@/components/SheetModal';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing, themed, tracking } from '@/theme';

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  /** Anything else to show under the message. */
  children?: ReactNode;
  /** If provided, shows a text field initialized with `initialValue`. */
  input?: {
    placeholder?: string;
    initialValue?: string;
    secure?: boolean;
    /** An empty answer is one too (an email taken off an account). */
    optional?: boolean;
  };
  confirmLabel: string;
  /** Optional third choice, neither confirm nor cancel (e.g. «Don't remind
   *  me»). Goes on its own line so three labels never crowd one row.
   *  `align` says which end of that line: 'start' for the ones that dismiss,
   *  which stay out of the way, and 'end' to stack it over the confirm when
   *  both are answers to the same question and get compared to each other.
   *  `icon` sits after the label, for the ones a word alone does not describe:
   *  a line of grey text among grey text reads as a label, and `open-outline`
   *  is what says this one leaves the app. */
  neutral?: {
    label: string;
    onPress: () => void;
    align?: 'start' | 'end';
    icon?: keyof typeof Icon.glyphMap;
  };
  destructive?: boolean;
  /** It says something and asks nothing: one button. */
  told?: boolean;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export function Dialog({
  visible,
  title,
  message,
  children,
  input,
  confirmLabel,
  neutral,
  destructive,
  told,
  onCancel,
  onConfirm,
}: Props) {
  const t = useT();
  const [value, setValue] = useState(input?.initialValue ?? '');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  // Up from when it is asked for until it has slid out, which outlasts
  // `visible`: callers turn that off the moment an answer is given.
  const [open, setOpen] = useState(visible);
  if (visible && !open) setOpen(true);
  const closeRef = useRef<(after?: () => void) => void>(() => {});
  /** The caller closed it (it answered), as opposed to a swipe or a tap outside. */
  const answered = useRef(false);
  /**
   * What it says, as of the last moment it was asked for. Callers clear the
   * state their title and message come from as they answer, and the sheet is
   * still sliding out then: the words used to change under the finger.
   */
  const [words, setWords] = useState({ title, message });
  if (visible && (words.title !== title || words.message !== message)) setWords({ title, message });
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  // Reset the text every time it opens.
  useEffect(() => {
    if (visible) setValue(input?.initialValue ?? '');
  }, [visible, input?.initialValue]);

  // The caller answered: slide out, then go.
  useEffect(() => {
    if (!visible && open) {
      answered.current = true;
      closeRef.current();
    }
  }, [visible, open]);

  // A dialog that asks for a word opens ready to be typed in. Not `autoFocus`:
  // the field is attached before the modal's window takes the focus, and the
  // keyboard had nowhere to rise. Once the sheet is up, it does.
  // On whether there is a field, not on the object: callers write it inline,
  // so it is a new one on every render, and each one focused the field again
  // and brought back a keyboard that had been put away.
  const hasInput = !!input;
  useEffect(() => {
    if (!visible || !hasInput) return;
    const id = setTimeout(() => inputRef.current?.focus(), 260);
    return () => clearTimeout(id);
  }, [visible, hasInput]);

  // The keyboard. Whether the window shrinks for it depends on the platform
  // and the Android version, so the sheet looks: if its bottom ends up under
  // the keyboard's top, it rises by the difference, and by nothing otherwise.
  const bodyRef = useRef<View>(null);
  const [lift, setLift] = useState(0);
  const liftRef = useRef(0);
  useEffect(() => {
    if (!hasInput) return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      bodyRef.current?.measureInWindow((_x, y, _w, h) => {
        const bottom = y + h + liftRef.current;
        const next = Math.max(0, bottom - e.endCoordinates.screenY + spacing.md);
        liftRef.current = next;
        setLift(next);
      });
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      liftRef.current = 0;
      setLift(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [hasInput]);

  const canConfirm = input ? !!input.optional || value.trim().length > 0 : true;

  return (
    <SheetModal
      visible={open}
      onClosed={() => {
        setOpen(false);
        // Swiped away or tapped outside, with the caller still asking. Not
        // after the caller closed it: then it is still asking only because it
        // asked again while this slid out, and it opens once more instead.
        const byCaller = answered.current;
        answered.current = false;
        if (!byCaller && visibleRef.current) onCancel();
      }}
    >
      {(close) => {
        closeRef.current = close;
        return (
          <View ref={bodyRef} style={[styles.body, lift > 0 && { marginBottom: lift }]}>
            <Text style={styles.title}>{words.title}</Text>
            {words.message ? <Text style={styles.message}>{words.message}</Text> : null}
            {children}
            {input ? (
              <TextInput
                ref={inputRef}
                style={[styles.input, focused && { borderColor: colors.accent }]}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={input.placeholder}
                placeholderTextColor={colors.textMuted}
                value={value}
                onChangeText={setValue}
                secureTextEntry={input.secure}
                returnKeyType="done"
                onSubmitEditing={() => canConfirm && onConfirm(value.trim())}
              />
            ) : null}
            {neutral ? (
              <Pressable
                hitSlop={8}
                style={[styles.neutral, neutral.align === 'end' && { alignSelf: 'flex-end' }]}
                onPress={neutral.onPress}
              >
                <Text style={styles.neutralText}>{neutral.label}</Text>
                {neutral.icon ? (
                  <Icon name={neutral.icon} size={15} color={colors.textSecondary} />
                ) : null}
              </Pressable>
            ) : null}
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={!canConfirm}
                onPress={() => onConfirm(value.trim())}
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: destructive ? colors.danger : colors.accent },
                  !canConfirm && { opacity: 0.4 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text
                  style={[styles.confirmText, !destructive && { color: colors.onAccent }]}
                  numberOfLines={1}
                >
                  {confirmLabel}
                </Text>
              </Pressable>
              {told ? null : (
              <Pressable
                accessibilityRole="button"
                onPress={onCancel}
                style={({ pressed }) => [styles.button, styles.cancelButton, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.cancelText} numberOfLines={1}>
                  {t('Cancel')}
                </Text>
              </Pressable>
              )}
            </View>
          </View>
        );
      }}
    </SheetModal>
  );
}

const styles = themed((colors) => ({
  body: { gap: spacing.md, paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  title: { color: colors.text, fontSize: fontSize.lg, letterSpacing: tracking.heading, fontWeight: '700' },
  message: { color: colors.textSecondary, fontSize: fontSize.md, lineHeight: 22 },
  input: {
    backgroundColor: colors.surfaceHighlight,
    color: colors.text,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    height: 50,
    fontSize: fontSize.md,
  },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  button: {
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  cancelButton: { backgroundColor: colors.surfaceHighlight },
  cancelText: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  confirmText: { color: '#FFFFFF', fontSize: fontSize.md, fontWeight: '700' },
  neutral: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  neutralText: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: '500' },
}));
