import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { listAllPlaces } from '../repositories/places';
import { listItems } from '../repositories/items';
import { listAllPlacements } from '../repositories/placements';
import Constants from 'expo-constants';

export async function exportData(): Promise<void> {
  const [places, items, placements] = await Promise.all([
    listAllPlaces(),
    listItems(),
    listAllPlacements(),
  ]);

  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
    // Photos: local URIs only — binaries not bundled. See docs/export-format.md.
    places,
    items,
    placements,
  };

  const json = JSON.stringify(payload, null, 2);
  const path = `${FileSystem.cacheDirectory}organizer-export-${Date.now()}.json`;
  await FileSystem.writeAsStringAsync(path, json, { encoding: FileSystem.EncodingType.UTF8 });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(path, {
      mimeType: 'application/json',
      dialogTitle: 'Export Organizer data',
    });
  }
}
