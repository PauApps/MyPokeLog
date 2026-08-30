import { TYPE_COLORS } from '../data/constants.js';
import { t } from '../i18n/i18nService.js';
import { calculateGlobalProgress, loadCaughtSet } from '../services/storageService.js';
import { GAME_CONFIGS } from '../data/gameConfigs.js';

let activeProgressSubTab = 'all';

/**
 * Calculates next milestone target based on total dex length and current caught count.
 */
export function calculateNextMilestone(caughtCount, totalCount) {
  if (totalCount === 0) return { target: 10, remaining: 10, progressPct: 0 };
  if (caughtCount >= totalCount) {
    return { target: totalCount, remaining: 0, progressPct: 100, isCompleted: true };
  }

  const milestones = [10, 25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1025];
  let target = totalCount;

  for (const m of milestones) {
    if (m > caughtCount) {
      target = Math.min(m, totalCount);
      break;
    }
  }

  const prevMilestone = milestones.slice().reverse().find(m => m <= caughtCount) || 0;
  const range = target - prevMilestone;
  const progressInRange = caughtCount - prevMilestone;
  const progressPct = range > 0 ? Math.min(100, Math.round((progressInRange / range) * 100)) : 100;

  return {
    target,
    remaining: target - caughtCount,
    progressPct,
    isCompleted: false
  };
}

/**
 * Renders the full "Tu progreso" screen including Active Pokédex & Global Progress Overview.
 * Displays independent statistics for both Normal and Shiny Pokédex.
 */
export function renderProgressScreen(containerEl, activeList, caughtSet, options = {}) {
  if (!containerEl) return;

  let allGameConfigs = options.allGameConfigs || GAME_CONFIGS;
  let onSelectGame = options.onSelectGame;
  let currentDexConfig = options.currentDexConfig || null;

  // Support options object signature flexibility
  if (containerEl && !containerEl.nodeType && containerEl.containerEl) {
    const opts = containerEl;
    containerEl = opts.containerEl;
    activeList = opts.activeList;
    caughtSet = opts.caughtSet;
    allGameConfigs = opts.allGameConfigs || GAME_CONFIGS;
    onSelectGame = opts.onSelectGame;
    currentDexConfig = opts.currentDexConfig || null;
  }

  const total = activeList ? activeList.length : 0;
  
  // Calculate Normal and Shiny catches for active Dex
  let caughtNormal = 0;
  let caughtShiny = 0;
  const typeCounts = {};

  Object.keys(TYPE_COLORS).forEach(type => {
    typeCounts[type] = 0;
  });

  const normalSet = currentDexConfig ? loadCaughtSet(currentDexConfig, 'normal') : (caughtSet || new Set());
  const shinySet = currentDexConfig ? loadCaughtSet(currentDexConfig, 'shiny') : new Set();

  if (activeList) {
    activeList.forEach(p => {
      if (normalSet.has(p.nationalNum)) {
        caughtNormal++;
        if (p.type1 && typeCounts[p.type1] !== undefined) {
          typeCounts[p.type1]++;
        }
        if (p.type2 && typeCounts[p.type2] !== undefined) {
          typeCounts[p.type2]++;
        }
      }
      if (shinySet.has(p.nationalNum)) {
        caughtShiny++;
      }
    });
  }

  const activeMode = options.collectionMode || 'normal';
  const activeCaughtCount = activeMode === 'shiny' ? caughtShiny : caughtNormal;

  const completionPctNormal = total > 0 ? ((caughtNormal / total) * 100).toFixed(0) : '0';
  const completionPctShiny = total > 0 ? ((caughtShiny / total) * 100).toFixed(0) : '0';

  const milestoneInfo = calculateNextMilestone(activeCaughtCount, total);

  const sortedTypes = Object.entries(typeCounts)
    .filter(([_, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  const maxTypeCount = sortedTypes.length > 0 ? Math.max(...sortedTypes.map(t => t[1])) : 1;

  const typeBarsHTML = sortedTypes.length > 0
    ? sortedTypes.map(([typeName, count]) => {
        const color = TYPE_COLORS[typeName] || '#78c850';
        const translatedType = t(`types.${typeName}`);
        const barWidthPct = Math.max(10, Math.round((count / maxTypeCount) * 100));

        return `
          <div class="progress-type-row">
            <span class="progress-type-name" style="color: ${color};">${translatedType}</span>
            <div class="progress-type-track">
              <div class="progress-type-bar" style="width: ${barWidthPct}%; background-color: ${color};"></div>
            </div>
            <span class="progress-type-count">${count}</span>
          </div>
        `;
      }).join('')
    : `<div class="progress-empty-types">${t('labels.missingOnly')}</div>`;

  const remainingText = milestoneInfo.isCompleted
    ? t('progressView.allComplete')
    : t('progressView.remainingText', { count: `<strong>${milestoneInfo.remaining}</strong>`, target: milestoneInfo.target });

  // Calculate Global Progress Overview for BOTH Normal and Shiny
  const globalNormalStats = calculateGlobalProgress(allGameConfigs, 'normal');
  const globalShinyStats = calculateGlobalProgress(allGameConfigs, 'shiny');

  const gamesProgressHTML = globalNormalStats.gamesProgress.map((gNormal, idx) => {
    const gShiny = globalShinyStats.gamesProgress[idx] || gNormal;
    const rawName = gNormal.gameName || gNormal.gameKey;
    const cleanName = rawName.replace(/^Gen\s*\d+:\s*/i, '').replace(/\s*\([^)]*\)/g, '').trim();
    const isNormalCompleted = gNormal.isCompleted;
    const isShinyCompleted = gShiny.isCompleted;

    return `
      <div class="progress-game-item ${(isNormalCompleted && isShinyCompleted) ? 'completed' : ''}" data-game="${gNormal.gameKey}">
        <div class="progress-game-header">
          <span class="progress-game-title">${cleanName}</span>
          <div class="progress-game-badges" style="display: flex; gap: 4px; align-items: center;">
            ${isNormalCompleted ? `<span class="progress-game-badge" style="background: rgba(16, 185, 129, 0.2); color: #10b981; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">Normal 100%</span>` : ''}
            ${isShinyCompleted ? `<span class="progress-game-badge" style="background: rgba(245, 158, 11, 0.2); color: #f59e0b; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">✨ Shiny 100%</span>` : ''}
          </div>
        </div>
        
        <!-- Normal Bar -->
        <div class="progress-game-bar-label" style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 3px; color: #94a3b8;">
          <span>Normal: ${gNormal.caughtCount} / ${gNormal.totalCount}</span>
          <span>${gNormal.percentage}%</span>
        </div>
        <div class="progress-game-bar-track" style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 9999px; overflow: hidden; margin-bottom: 6px;">
          <div class="progress-game-bar-fill" style="height: 100%; width: ${gNormal.percentage}%; background: #10b981; border-radius: 9999px; transition: width 0.3s ease;"></div>
        </div>

        <!-- Shiny Bar -->
        <div class="progress-game-bar-label" style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 3px; color: #fbbf24;">
          <span>✨ Shiny: ${gShiny.caughtCount} / ${gShiny.totalCount}</span>
          <span>${gShiny.percentage}%</span>
        </div>
        <div class="progress-game-bar-track" style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 9999px; overflow: hidden;">
          <div class="progress-game-bar-fill" style="height: 100%; width: ${gShiny.percentage}%; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); border-radius: 9999px; transition: width 0.3s ease;"></div>
        </div>
      </div>
    `;
  }).join('');

  const globalTitleText = t('progressView.globalTitle') || 'Visión de Progreso Global';
  const globalSubtitleText = t('progressView.globalSubtitle') || 'Resumen consolidado de todas tus partidas y especies capturadas en MyPokeLog.';
  const activeDexTitleText = t('progressView.activeDexTitle') || 'Pokédex Activa';

  containerEl.innerHTML = `
    <div class="screen-header">
      <h1 class="screen-title" data-i18n="progressView.title">${t('progressView.title')}</h1>
    </div>

    <!-- Pestañas Rápidas de Progreso -->
    <div class="progress-subtabs-row">
      <button type="button" class="progress-subtab-btn ${activeProgressSubTab === 'all' ? 'active' : ''}" data-subtab="all" data-i18n="progressView.subtabAll">${t('progressView.subtabAll')}</button>
      <button type="button" class="progress-subtab-btn ${activeProgressSubTab === 'active' ? 'active' : ''}" data-subtab="active">${activeDexTitleText}</button>
      <button type="button" class="progress-subtab-btn ${activeProgressSubTab === 'global' ? 'active' : ''}" data-subtab="global">${globalTitleText}</button>
    </div>

    <!-- SECCIÓN 1: POKÉDEX ACTIVA -->
    <div id="progress-section-active" style="${activeProgressSubTab === 'global' ? 'display: none;' : 'display: block;'}">
      <div class="progress-section-divider">
        <h2 class="progress-subhead">${activeDexTitleText}</h2>
      </div>

      <!-- KPI Cards Activos (Normal vs Shiny) -->
      <div class="progress-kpi-grid">
        <div class="kpi-card kpi-caught">
          <span class="kpi-value">${caughtNormal} / ${total}</span>
          <span class="kpi-label">${t('progressView.caughtNormalBadge')}</span>
        </div>
        <div class="kpi-card kpi-shiny" style="border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.08);">
          <span class="kpi-value" style="color: #f59e0b;">${caughtShiny} / ${total}</span>
          <span class="kpi-label" style="color: #fbbf24;">${t('progressView.caughtShinyBadge')}</span>
        </div>
        <div class="kpi-card kpi-completed">
          <span class="kpi-value">${completionPctNormal}% / ${completionPctShiny}%</span>
          <span class="kpi-label">${t('progressView.completedDualBadge')}</span>
        </div>
      </div>

      <!-- Desktop 2-Column Split para Pokédex Activa -->
      <div class="progress-desktop-split">
        <!-- Próximo Hito Card -->
        <div class="progress-section-card">
          <div class="progress-section-header">
            <span class="progress-section-label" data-i18n="progressView.nextMilestone">${t('progressView.nextMilestone')}</span>
            <span class="milestone-ratio">${activeCaughtCount} / ${milestoneInfo.target}</span>
          </div>
          <div class="milestone-bar-track">
            <div class="milestone-bar-fill" style="width: ${milestoneInfo.progressPct}%; ${activeMode === 'shiny' ? 'background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);' : ''}"></div>
          </div>
          <p class="milestone-hint">${remainingText}</p>
        </div>

        <!-- Capturados por Tipo Card -->
        <div class="progress-section-card">
          <div class="progress-section-header">
            <span class="progress-section-label" data-i18n="progressView.byType">${t('progressView.byType')}</span>
          </div>
          <div class="progress-types-list">
            ${typeBarsHTML}
          </div>
        </div>
      </div>
    </div>

    <!-- SECCIÓN 2: VISIÓN DE PROGRESO GLOBAL -->
    <div id="progress-section-global" style="${activeProgressSubTab === 'active' ? 'display: none;' : 'display: block;'}">
      <div class="progress-section-divider global-divider">
        <h2 class="progress-subhead">${globalTitleText}</h2>
        <p class="progress-subhead-desc">${globalSubtitleText}</p>
      </div>

      <!-- 4 KPI Cards Globales (Normal vs Shiny) -->
      <div class="progress-kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
        <div class="kpi-card kpi-caught">
          <span class="kpi-value">${globalNormalStats.uniqueCaughtCount} / 1025</span>
          <span class="kpi-label">${t('progressView.uniqueNormalBadge', { pct: globalNormalStats.uniquePercentage })}</span>
        </div>
        <div class="kpi-card kpi-shiny" style="border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.08);">
          <span class="kpi-value" style="color: #f59e0b;">${globalShinyStats.uniqueCaughtCount} / 1025</span>
          <span class="kpi-label" style="color: #fbbf24;">${t('progressView.uniqueShinyBadge', { pct: globalShinyStats.uniquePercentage })}</span>
        </div>
        <div class="kpi-card kpi-completed">
          <span class="kpi-value">${globalNormalStats.completedGamesCount} | ✨ ${globalShinyStats.completedGamesCount}</span>
          <span class="kpi-label">${t('progressView.gamesCompletedBadge')}</span>
        </div>
        <div class="kpi-card kpi-pending">
          <span class="kpi-value">${globalNormalStats.totalCatchesAllDexes} | ✨ ${globalShinyStats.totalCatchesAllDexes}</span>
          <span class="kpi-label">${t('progressView.totalCatchesBadge')}</span>
        </div>
      </div>

      <!-- Colección Global de Especies Únicas (Normal vs Shiny Bars) -->
      <div class="progress-section-card" style="margin-top: 16px;">
        <div class="progress-section-header">
          <span class="progress-section-label" data-i18n="progressView.uniqueSpeciesCardTitle">${t('progressView.uniqueSpeciesCardTitle')}</span>
        </div>
        
        <div class="progress-game-bar-label" style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; color: #e2e8f0;">
          <span>${t('progressView.uniqueNormalLabel')} <strong>${globalNormalStats.uniqueCaughtCount}</strong> / 1025</span>
          <span style="color: #10b981; font-weight: 700;">${globalNormalStats.uniquePercentage}%</span>
        </div>
        <div class="milestone-bar-track" style="margin-bottom: 14px; height: 10px; background: rgba(255,255,255,0.08); border-radius: 9999px; overflow: hidden;">
          <div class="milestone-bar-fill" style="width: ${globalNormalStats.uniquePercentage}%; background: #10b981; height: 100%; border-radius: 9999px; transition: width 0.3s ease;"></div>
        </div>

        <div class="progress-game-bar-label" style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; color: #fbbf24;">
          <span>${t('progressView.uniqueShinyLabel')} <strong>${globalShinyStats.uniqueCaughtCount}</strong> / 1025</span>
          <span style="color: #f59e0b; font-weight: 700;">${globalShinyStats.uniquePercentage}%</span>
        </div>
        <div class="milestone-bar-track" style="height: 10px; background: rgba(255,255,255,0.08); border-radius: 9999px; overflow: hidden;">
          <div class="milestone-bar-fill" style="width: ${globalShinyStats.uniquePercentage}%; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); height: 100%; border-radius: 9999px; transition: width 0.3s ease;"></div>
        </div>
      </div>

      <!-- Desglose de Progreso por Juego (Normal + Shiny) -->
      <div class="progress-section-card" style="margin-top: 16px;">
        <div class="progress-section-header">
          <span class="progress-section-label" data-i18n="progressView.gamesProgressTitle">${t('progressView.gamesProgressTitle')}</span>
          <span class="milestone-ratio" style="font-size: 11px;">${t('progressView.gamesCompletedDual', { normal: globalNormalStats.completedGamesCount, shiny: globalShinyStats.completedGamesCount })}</span>
        </div>
        <div class="progress-games-grid">
          ${gamesProgressHTML}
        </div>
      </div>
    </div>
  `;

  // Subtab buttons click listeners
  containerEl.querySelectorAll('.progress-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-subtab');
      if (mode) {
        activeProgressSubTab = mode;
        containerEl.querySelectorAll('.progress-subtab-btn').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-subtab') === mode);
        });
        const activeSec = containerEl.querySelector('#progress-section-active');
        const globalSec = containerEl.querySelector('#progress-section-global');
        if (activeSec) {
          activeSec.style.display = (mode === 'global') ? 'none' : 'block';
        }
        if (globalSec) {
          globalSec.style.display = (mode === 'active') ? 'none' : 'block';
        }
      }
    });
  });

  // Click on any game card in the global breakdown switches to that game
  containerEl.querySelectorAll('.progress-game-item').forEach(item => {
    item.addEventListener('click', () => {
      const gKey = item.getAttribute('data-game');
      if (onSelectGame && gKey) {
        onSelectGame(gKey);
      }
    });
  });
}
