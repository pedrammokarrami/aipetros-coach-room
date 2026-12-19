// Vendored from pedrammokarrami/Aipetros-ui-generetor
// (src/engine/GenreDetector.js, branch feature/uix-maker-phase1).
//
// Generic request → game resolver. It asks the configured API providers to
// search the user's request and derives the game identity/genre from the
// response. The provider beside this module (../api/gaming-service.js) is this
// app's own bridge to the coach catalog and the Steam store.

import { gamingApi, UNAVAILABLE_MESSAGE } from '../api/gaming-service.js';

export class GenreDetector {
  constructor({ api = gamingApi } = {}) {
    this.api = api;
  }

  async analyze(userRequest) {
    const query = String(userRequest ?? '').trim().slice(0, 120);
    if (!query) throw new Error(UNAVAILABLE_MESSAGE);
    const result = await this.api.searchGames(query);
    if (!result?.available || !Array.isArray(result.data) || !result.data.length) {
      throw new Error(result?.message ?? UNAVAILABLE_MESSAGE);
    }
    const game = result.data[0];
    return {
      gameName: game.name,
      genre: game.genres?.[0] ?? 'general',
      metadata: game,
    };
  }
}
