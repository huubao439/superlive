import { createDemoPreset } from '../../overlay/defaults';
import { selectActivePreset, usePresetStore } from '../presetStore';

describe('presetStore', () => {
  beforeEach(() => {
    const demo = createDemoPreset();
    usePresetStore.setState({ presets: [demo], activeId: demo.id });
  });

  const active = () => selectActivePreset(usePresetStore.getState());

  it('creates, duplicates, renames and selects presets', () => {
    const s = usePresetStore.getState();
    s.createPreset('Dưỡng Sinh Cup');
    expect(active().name).toBe('Dưỡng Sinh Cup');

    s.updateTeam('home', { name: 'Team A', code: 'TMA' });
    s.duplicatePreset(active().id);
    const copy = active();
    expect(copy.name).toBe('Dưỡng Sinh Cup (copy)');
    expect(copy.scoreboard.home.code).toBe('TMA');

    // The copy is independent of the original.
    s.updateTeam('home', { code: 'XYZ' });
    const original = usePresetStore.getState().presets.find((p) => p.name === 'Dưỡng Sinh Cup');
    expect(original?.scoreboard.home.code).toBe('TMA');

    s.renamePreset(copy.id, 'Cup 2');
    expect(active().name).toBe('Cup 2');
    expect(usePresetStore.getState().presets).toHaveLength(3);
  });

  it('never deletes the last preset and re-points the active one', () => {
    const s = usePresetStore.getState();
    const first = active().id;
    s.deletePreset(first);
    expect(usePresetStore.getState().presets).toHaveLength(1);

    s.createPreset('Second');
    s.deletePreset(active().id);
    expect(active().id).toBe(first);
  });

  it('updates layout without touching other layers', () => {
    const s = usePresetStore.getState();
    const before = active().layout.logo;
    s.setLayout('scoreboard', { x: 0.3, visible: false });
    expect(active().layout.scoreboard).toMatchObject({ x: 0.3, visible: false });
    expect(active().layout.logo).toBe(before);
  });
});
