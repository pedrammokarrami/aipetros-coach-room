/**
 * GameRecordPanel — the record of the hub card whose room this is.
 *
 * The room is opened from one card of the hub, and that card is a real record of
 * the API (GET /api/v1/games/{id}): how the game ranks, its genre, its realm
 * and the platforms it plays on. The panel carries that same record inside the
 * room, so the coach sees which game a lesson belongs to without going back.
 */
import { resolveLocalizedText, type GameDefinition, type Language } from '../../types/api';

export interface GameRecordView {
  /** The card's own title, resolved for the room's language. */
  name: string;
  ratingLabel: string;
  ratingValue: number;
  genre: string;
  realm: string;
  platforms: string[];
}

const DEFAULT_ACCENT = '#38bdf8';

const PLATFORM_LABELS: Record<string, string> = {
  pc: 'PC',
  ps5: 'PS5',
  xbox: 'XBOX',
  switch: 'SWITCH',
  ipad: 'IPAD',
  ios: 'iOS',
  android: 'ANDROID',
};

/** A record's genre and realm arrive as API keys (battle_royale, sports_court). */
function humanize(value: string): string {
  return value
    .split(/[-_\s]+/g)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

function platformLabel(id: string): string {
  const key = id.trim().toLowerCase();
  return PLATFORM_LABELS[key] ?? id.trim().toUpperCase();
}

/**
 * The card's record for the room. The hub already passes the card's name in the
 * URL, so the panel can stand on that alone while the record is still loading.
 */
export function gameRecordView(
  game: GameDefinition | null,
  language: Language,
  fallbackName: string,
): GameRecordView | null {
  const cardName = fallbackName.trim();
  if (!game) {
    return cardName
      ? { name: cardName, ratingLabel: '', ratingValue: 0, genre: '', realm: '', platforms: [] }
      : null;
  }
  return {
    name: resolveLocalizedText(game.name, language) || cardName || game.id,
    ratingLabel: game.ratingLabel ?? '',
    ratingValue: game.ratingValue ?? 0,
    genre: game.genre ?? '',
    realm: game.realm ?? '',
    platforms: game.platforms ?? [],
  };
}

interface GameRecordPanelProps {
  record: GameRecordView;
  accentHex: string;
}

export function GameRecordPanel({ record, accentHex }: GameRecordPanelProps) {
  const accent = /^#[0-9a-f]{3,8}$/i.test(accentHex.trim()) ? accentHex.trim() : DEFAULT_ACCENT;
  const rating = Math.max(0, Math.min(100, record.ratingValue));
  const hasRating = rating > 0;
  const ratingLabel = record.ratingLabel || 'RATING';

  return (
    <div
      data-testid="game-record"
      className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] left-2 z-20 w-[min(21rem,92%)] sm:bottom-6 sm:left-6 sm:w-[22rem]"
    >
      <div className="rounded-2xl border border-white/10 bg-[#060b12]/82 px-3.5 py-3 backdrop-blur-2xl">
        <div className="flex items-baseline justify-between gap-3">
          <span
            data-testid="game-record-name"
            className="truncate text-[15px] font-semibold tracking-tight text-white"
          >
            {record.name}
          </span>
          {hasRating && (
            <span className="shrink-0 font-mono text-[9.5px] font-semibold tracking-[0.16em] text-slate-400">
              {ratingLabel.toUpperCase()}
              <span
                data-testid="game-record-rating"
                className="ml-1.5 text-[14px] font-bold tracking-normal text-white"
              >
                {rating}
              </span>
            </span>
          )}
        </div>

        {hasRating && (
          <div
            data-testid="game-record-bar"
            className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"
          >
            <div
              className="h-full rounded-full"
              style={{ width: rating + '%', backgroundColor: accent }}
            />
          </div>
        )}

        {(record.genre || record.realm) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {record.genre && (
              <span className="flex items-baseline gap-1.5">
                <span className="font-mono text-[9px] tracking-[0.16em] text-slate-500">GENRE</span>
                <span className="text-[11px] font-semibold text-slate-200">
                  {humanize(record.genre)}
                </span>
              </span>
            )}
            {record.realm && (
              <span className="flex items-baseline gap-1.5">
                <span className="font-mono text-[9px] tracking-[0.16em] text-slate-500">REALM</span>
                <span className="text-[11px] font-semibold text-slate-200">
                  {humanize(record.realm)}
                </span>
              </span>
            )}
          </div>
        )}

        {record.platforms.length > 0 && (
          <div
            data-testid="game-record-platforms"
            className="mt-2 flex flex-wrap gap-1"
          >
            {record.platforms.map((id) => (
              <span
                key={id}
                className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.08em] text-slate-300"
              >
                {platformLabel(id)}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
