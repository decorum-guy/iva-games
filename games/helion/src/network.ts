import { strategyClient, type StrategyLink } from '@iva-games/session-kit/strategy-client';
import { END, type State, type Command } from './engine';

export type RoomLink = StrategyLink<State>;
export const connect = strategyClient<State, Command>('helion', END);
