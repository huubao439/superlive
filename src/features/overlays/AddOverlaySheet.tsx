import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { safePickImage } from '../../components/ImageRow';
import { RedButton, type IconName } from '../../components/kit';
import {
  createHtml,
  createImage,
  createOverlay,
  createScoreboard,
  createWeb,
  normalizeUrl,
} from '../../overlay/defaults';
import { HTML_TEMPLATES } from '../../overlay/html/templates';
import type { HtmlOverlay, Overlay, ScoreboardStyle } from '../../overlay/types';
import { colors, radius, spacing } from '../../theme';
import { GlassSheet } from '../platforms/components';

type View_ = 'menu' | 'templates' | 'html' | 'url';

/**
 * "Add overlay": a grid of what can go on the stream (image, ready-made templates, your own HTML,
 * a live web page, text, ticker, scoreboard). `onAdd` receives the new overlay; `openEdit` asks
 * the caller to open its edit sheet straight away (pasting HTML code).
 */
export function AddOverlaySheet({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (overlay: Overlay, opts?: { openEdit?: boolean }) => void;
}) {
  const [view, setView] = useState<View_>('menu');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addImage = async () => {
    const img = await safePickImage({ maxSize: 1920, format: 'png' });
    if (img) onAdd(createImage(img, 'Image'));
  };

  const importFile = async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/html', 'text/plain', 'application/xhtml+xml'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const text = asset.file ? await asset.file.text() : await (await fetch(asset.uri)).text();
      if (!text.trim()) throw new Error('The file is empty.');
      onAdd(importedHtml(asset.name, text));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const addUrl = () => {
    const t = url.trim();
    if (!t || !/^[^\s]+\.[^\s]+/.test(t.replace(/^https?:\/\//i, ''))) {
      setError('Enter a web address, e.g. https://example.com/widget');
      return;
    }
    onAdd(createWeb(normalizeUrl(t)));
  };

  const back = () => {
    setError(null);
    setView('menu');
  };

  const title =
    view === 'templates'
      ? 'Templates'
      : view === 'html'
        ? 'Import HTML'
        : view === 'url'
          ? 'Embed URL'
          : 'Add overlay';

  return (
    <GlassSheet title={title} onClose={onClose} maxHeight="88%" testID="sheet-add">
      {view !== 'menu' ? (
        <Pressable onPress={back} style={s.back} accessibilityRole="button" testID="add-back">
          <Ionicons name="chevron-back" size={20} color={colors.text} />
          <Text style={s.backText}>All types</Text>
        </Pressable>
      ) : null}

      {view === 'menu' ? (
        <View style={s.grid}>
          <Tile
            icon="image-outline"
            color="#34C759"
            label="Image"
            onPress={() => void addImage()}
            testID="add-image"
          />
          <Tile
            icon="albums-outline"
            color="#FF9F0A"
            label="Template"
            onPress={() => setView('templates')}
            testID="add-template"
          />
          <Tile
            icon="code-slash"
            color="#0A84FF"
            label="Import HTML"
            onPress={() => setView('html')}
            testID="add-import-html"
          />
          <Tile
            icon="globe-outline"
            color="#5E5CE6"
            label="Embed URL"
            onPress={() => setView('url')}
            testID="add-url"
          />
          <Tile
            icon="football-outline"
            color={colors.accent}
            label="Scoreboard"
            onPress={() => onAdd(createScoreboard())}
            testID="add-scoreboard"
          />
          <Tile
            icon="reorder-two-outline"
            color="#FF375F"
            label="Text Banner"
            onPress={() => onAdd(createOverlay('banner'))}
            testID="add-banner"
          />
          <Tile
            icon="text-outline"
            color="#64D2FF"
            label="Ticker"
            onPress={() => onAdd(createOverlay('ticker'))}
            testID="add-ticker"
          />
        </View>
      ) : null}

      {view === 'templates' ? (
        <>
          <Text style={s.group}>Scoreboards</Text>
          <View style={s.list}>
            {SCOREBOARD_DESIGNS.map((d) => (
              <Item
                key={d.style}
                icon="football-outline"
                title={d.title}
                hint={d.hint}
                onPress={() => onAdd({ ...createScoreboard(d.title), style: d.style })}
                testID={`add-sb-${d.style}`}
              />
            ))}
          </View>
          <Text style={s.group}>HTML · live score and clock</Text>
          <View style={s.list}>
            {HTML_TEMPLATES.filter((t) => t.id !== 'blank').map((t) => (
              <Item
                key={t.id}
                icon="code-slash"
                title={t.name}
                hint={t.description}
                onPress={() => onAdd(createHtml(t))}
                testID={`add-html-${t.id}`}
              />
            ))}
          </View>
        </>
      ) : null}

      {view === 'html' ? (
        <>
          <View style={s.list}>
            <Item
              icon="document-text-outline"
              title="Choose an .html file"
              hint={
                Platform.OS === 'web' ? 'From this computer' : 'From Files, iCloud Drive or AirDrop'
              }
              onPress={() => void importFile()}
              testID="add-html-file"
            />
            <Item
              icon="clipboard-outline"
              title="Paste code"
              hint="Start from a blank page and paste your HTML + CSS"
              onPress={() =>
                onAdd(createHtml(HTML_TEMPLATES.find((t) => t.id === 'blank')), { openEdit: true })
              }
              testID="add-html-paste"
            />
          </View>
          <Text style={s.note}>
            Scripts are removed. Use {'{{homeScore}}'}, {'{{clock}}'}, {'{{homeName}}'} and the
            other placeholders to show live match data; the page background stays see-through.
          </Text>
        </>
      ) : null}

      {view === 'url' ? (
        <>
          <TextInput
            value={url}
            onChangeText={setUrl}
            placeholder="https://example.com/widget"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onSubmitEditing={addUrl}
            style={s.input}
            testID="add-url-input"
          />
          <RedButton label="Add web page" onPress={addUrl} testID="add-url-confirm" />
          <Text style={s.note}>
            A live page (league table, sponsor widget, chat box) is loaded with its scripts and
            captured into the stream every few seconds.
          </Text>
        </>
      ) : null}

      {error ? (
        <Text style={s.error} testID="add-error">
          {error}
        </Text>
      ) : null}
    </GlassSheet>
  );
}

const SCOREBOARD_DESIGNS: { style: ScoreboardStyle; title: string; hint: string }[] = [
  { style: 'classic', title: 'Classic scoreboard', hint: 'Team boxes, brand logo, clock tab' },
  { style: 'compact', title: 'Bar scoreboard', hint: 'One dark bar with team colours' },
  { style: 'centered', title: 'Wide scoreboard', hint: 'Full team names, centred' },
];

/** An imported file becomes a full-frame HTML overlay named after the file. */
export function importedHtml(fileName: string, html: string): HtmlOverlay {
  const o = createHtml(HTML_TEMPLATES.find((t) => t.id === 'blank'));
  return {
    ...o,
    name: fileName.replace(/\.(x?html?|txt)$/i, '') || 'Imported HTML',
    html,
    width: 1920,
    height: 1080,
    layout: { x: 0, y: 0, scale: 1 },
  };
}

function Tile({
  icon,
  color,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  color: string;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [s.tile, pressed && { backgroundColor: 'rgba(255,255,255,0.14)' }]}
    >
      <View style={[s.tileIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={28} color="#fff" />
      </View>
      <Text style={s.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Item({
  icon,
  title,
  hint,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  hint: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [s.item, pressed && { backgroundColor: 'rgba(255,255,255,0.14)' }]}
    >
      <Ionicons name={icon} size={24} color="#fff" />
      <View style={{ flex: 1 }}>
        <Text style={s.itemTitle}>{title}</Text>
        <Text style={s.itemHint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
      <Ionicons name="add-circle-outline" size={24} color={colors.textMuted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: 120,
    maxWidth: 200,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  tileIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backText: { color: colors.text, fontSize: 15 },
  group: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '700' },
  list: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 64,
  },
  itemTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  itemHint: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 },
  note: { color: 'rgba(255,255,255,0.65)', fontSize: 14, lineHeight: 20 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    minHeight: 54,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 17,
  },
  error: {
    color: '#fff',
    backgroundColor: 'rgba(255,31,31,0.22)',
    borderRadius: radius.sm,
    padding: spacing.sm,
    fontSize: 14,
  },
});
