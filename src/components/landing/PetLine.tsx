import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPets, petSentence, petsFromYou } from '../../lib/trakPets';
import { useTrakStore } from '../../store/useTrakStore';
import { useIsHydrated } from '../../theme/motion';
import { FONT_NUMERIC, FONT_SANS, useTheme } from '../../theme/theme';
import { AppIcon } from '../ui/AppIcon';
import { RollingNumber } from '../ui/RollingNumber';

interface PetLineProps {
  mine: number;
  /** Everyone's total, or null until Supabase has answered. */
  everyone: number | null;
}

const WEB = Platform.OS === 'web';
/** Hides the drawn line from screen readers; they hear one sentence instead. */
const HIDDEN = WEB
  ? ({ 'aria-hidden': true } as const)
  : ({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants' as const,
    } as const);

/**
 * The line under Trak on the landing page: a hint before the first pet, then
 * your count and everyone's, with the switch for his sounds beside it.
 */
export function PetLine({ mine: saved, everyone }: PetLineProps) {
  const { colors } = useTheme();
  // The page is built ahead of time with nothing saved; what this browser
  // remembers shows once the page has loaded, so the two never disagree.
  const hydrated = useIsHydrated();
  const mine = hydrated ? saved : 0;
  const storedSoundsOn = useTrakStore((s) => s.soundsOn);
  const soundsOn = hydrated ? storedSoundsOn : true;
  const setSoundsOn = useTrakStore((s) => s.setSoundsOn);
  const word = [styles.word, { color: colors.textSecondary }];
  const number = [styles.number, { color: colors.text }];
  const sentence = petSentence(mine, everyone);

  return (
    <View style={styles.row}>
      {/* As wide as the speaker button, so the words sit centred under Trak. */}
      <View style={styles.balance} />
      <View style={styles.line} accessible={!WEB} accessibilityLabel={WEB ? undefined : sentence}>
        {WEB ? (
          <Text style={styles.forScreenReaders} aria-live="polite">
            {sentence}
          </Text>
        ) : null}
        <View style={styles.line} {...HIDDEN}>
          {mine === 0 && everyone === null ? (
            <Text style={word}>Tap Trak to pet him.</Text>
          ) : (
            <>
              <RollingNumber value={mine} formatted={formatPets(mine)} style={number} />
              <Text style={word}>{` ${petsFromYou(mine)}`}</Text>
              {everyone !== null ? (
                <>
                  <Text style={word}>{'  ·  '}</Text>
                  <RollingNumber
                    value={everyone}
                    formatted={formatPets(everyone)}
                    style={number}
                  />
                  <Text style={word}>{' from everyone'}</Text>
                </>
              ) : null}
            </>
          )}
        </View>
      </View>
      <Pressable
        onPress={() => setSoundsOn(!soundsOn)}
        accessibilityRole="switch"
        aria-checked={soundsOn}
        accessibilityLabel="Trak’s sounds"
        style={({ pressed }) => [styles.sound, pressed && styles.pressed]}
      >
        <AppIcon
          name={soundsOn ? 'volume-high-outline' : 'volume-mute-outline'}
          size={17}
          color={colors.textSecondary}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 18,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexShrink: 1,
  },
  word: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  number: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: FONT_NUMERIC,
  },
  balance: { width: 32 },
  // A 44pt target that doesn't push the hero apart: it takes 32pt of the row.
  sound: {
    width: 44,
    height: 44,
    marginVertical: -13,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  forScreenReaders: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
