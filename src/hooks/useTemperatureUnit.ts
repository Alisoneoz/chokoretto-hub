import { useCallback, useEffect, useState } from 'react';
import type { TemperatureUnit } from '../lib/temperature';

const TEMP_UNIT_STORAGE_KEY = 'chokoretto_temp_unit';
const TEMP_UNIT_EVENT = 'chokoretto:temp-unit-change';

function readStoredTemperatureUnit(): TemperatureUnit {
  try {
    const stored = window.localStorage.getItem(TEMP_UNIT_STORAGE_KEY);
    if (stored === 'C' || stored === 'F') {
      return stored;
    }
  } catch {
    // Ignore localStorage access errors in restricted environments
  }
  return 'C';
}

/**
 * Independent temperature display unit preference (`'C' | 'F'`, default `'C'`),
 * persisted in localStorage under `chokoretto_temp_unit` and synced cleanly
 * across components and tabs without coupling to the `ES | EN` language toggle.
 */
export function useTemperatureUnit(): {
  unit: TemperatureUnit;
  setUnit: (nextUnit: TemperatureUnit) => void;
  toggleUnit: () => void;
} {
  const [unit, setUnitState] = useState<TemperatureUnit>(readStoredTemperatureUnit);

  useEffect(() => {
    function handleCustomEvent(event: Event) {
      const customEvent = event as CustomEvent<TemperatureUnit>;
      if (customEvent.detail === 'C' || customEvent.detail === 'F') {
        setUnitState(customEvent.detail);
      }
    }

    function handleStorageEvent(event: StorageEvent) {
      if (event.key !== TEMP_UNIT_STORAGE_KEY) return;
      if (event.newValue === 'C' || event.newValue === 'F') {
        setUnitState(event.newValue);
      }
    }

    window.addEventListener(TEMP_UNIT_EVENT, handleCustomEvent);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      window.removeEventListener(TEMP_UNIT_EVENT, handleCustomEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  const setUnit = useCallback((nextUnit: TemperatureUnit) => {
    setUnitState(nextUnit);
    try {
      window.localStorage.setItem(TEMP_UNIT_STORAGE_KEY, nextUnit);
    } catch {
      // Ignore storage quota or privacy errors
    }
    window.dispatchEvent(
      new CustomEvent<TemperatureUnit>(TEMP_UNIT_EVENT, { detail: nextUnit })
    );
  }, []);

  const toggleUnit = useCallback(() => {
    setUnit(unit === 'C' ? 'F' : 'C');
  }, [unit, setUnit]);

  return { unit, setUnit, toggleUnit };
}
