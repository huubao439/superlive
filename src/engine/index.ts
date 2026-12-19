/**
 * Single import point for the streaming engine. Screens import from '@/engine',
 * never from the module folder directly, so the engine can be swapped or mocked in one place.
 */
export { default as SuperliveEngine } from '../../modules/superlive-engine';
export type * from '../../modules/superlive-engine';
