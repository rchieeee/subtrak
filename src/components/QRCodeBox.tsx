import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADIUS, useTheme } from '../theme/theme';

interface QRCodeBoxProps {
  value: string;
  size?: number;
  caption?: string;
}

export function QRCodeBox({ value, size = 140, caption }: QRCodeBoxProps) {
  const { colors } = useTheme();

  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value || 'https://subtrak.vercel.app/app', {
        errorCorrectionLevel: 'M',
      });
      const count = qr.modules.size;
      const rows: boolean[][] = [];
      for (let r = 0; r < count; r += 1) {
        const row: boolean[] = [];
        for (let c = 0; c < count; c += 1) {
          row.push(Boolean(qr.modules.get(r, c)));
        }
        rows.push(row);
      }
      return { count, rows };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;

  const cellSize = Math.floor(size / matrix.count);
  const actualSize = cellSize * matrix.count;

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.frame,
          {
            borderColor: colors.border,
            backgroundColor: '#FFFFFF',
          },
        ]}
        accessibilityLabel={`QR code for ${value}`}
      >
        <View style={{ width: actualSize, height: actualSize }}>
          {matrix.rows.map((row, rIdx) => (
            <View key={rIdx} style={styles.row}>
              {row.map((dark, cIdx) => (
                <View
                  key={cIdx}
                  style={{
                    width: cellSize,
                    height: cellSize,
                    backgroundColor: dark ? '#151515' : '#FFFFFF',
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </View>
      {caption ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: 8,
  },
  frame: {
    borderRadius: RADIUS.outer,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    maxWidth: 210,
  },
});
