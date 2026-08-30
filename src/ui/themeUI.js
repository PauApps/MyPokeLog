import { loadTheme, saveTheme, loadSelectedMode, saveSelectedMode } from '../services/storageService.js';

let currentTheme = loadTheme();
let currentCollectionMode = loadSelectedMode();

export function getCollectionMode() {
  return currentCollectionMode;
}

export function setCollectionMode(mode) {
  currentCollectionMode = mode === 'shiny' ? 'shiny' : 'normal';
  saveSelectedMode(currentCollectionMode);
}

export function isGlobalShiny() {
  return currentCollectionMode === 'shiny';
}

export function setGlobalShiny(val) {
  setCollectionMode(val ? 'shiny' : 'normal');
}

export function initTheme(themeToggleBtn) {
  if (currentTheme === 'light') {
    document.body.classList.add('light-mode');
    if (themeToggleBtn) themeToggleBtn.textContent = '☀️ Claro';
  } else {
    document.body.classList.remove('light-mode');
    if (themeToggleBtn) themeToggleBtn.textContent = '🌙 Oscuro';
  }
}

export function toggleTheme(themeToggleBtn) {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  saveTheme(currentTheme);

  if (currentTheme === 'light') {
    document.body.classList.add('light-mode');
    if (themeToggleBtn) themeToggleBtn.textContent = '☀️ Claro';
  } else {
    document.body.classList.remove('light-mode');
    if (themeToggleBtn) themeToggleBtn.textContent = '🌙 Oscuro';
  }
}

export function toggleGlobalShiny(globalShinyBtn, onToggleCallback) {
  const newMode = currentCollectionMode === 'shiny' ? 'normal' : 'shiny';
  setCollectionMode(newMode);
  if (globalShinyBtn) {
    globalShinyBtn.classList.toggle('active', newMode === 'shiny');
    globalShinyBtn.style.backgroundColor = newMode === 'shiny' ? 'var(--accent-hover)' : '';
  }
  if (onToggleCallback) onToggleCallback();
}

