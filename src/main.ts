import { Game } from './game/Game';

// Main entry point
async function main(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiLayer = document.getElementById('ui-layer') as HTMLElement;

  if (!canvas || !uiLayer) {
    console.error('Required DOM elements not found');
    return;
  }

  // Create and initialize game
  const game = new Game(canvas, uiLayer);

  try {
    await game.init();
    game.start();
  } catch (error) {
    console.error('Failed to initialize game:', error);
    
    // Show error to user
    const loadingScreen = document.getElementById('loading-screen');
    if (loadingScreen) {
      const loadingText = loadingScreen.querySelector('.loading-text') as HTMLElement;
      if (loadingText) {
        loadingText.textContent = 'Failed to load game. Please refresh.';
        loadingText.style.color = '#e74c3c';
      }
    }
  }

  // Handle window focus/blur
  window.addEventListener('blur', () => {
    // Could pause the game here if desired
  });

  // Prevent right-click context menu
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // Handle resize
  window.addEventListener('resize', () => {
    // The SceneManager handles canvas resize internally
  });
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}

