import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class SubmitAnswerDto {
  @IsString()
  @IsNotEmpty()
  questionId: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  /**
   * TEXT for a typed answer, TRANSCRIPT for a confirmed speech transcript.
   * Defaults to TEXT so the typed flow is unchanged.
   */
  @IsIn(['TEXT', 'TRANSCRIPT'])
  @IsOptional()
  type?: 'TEXT' | 'TRANSCRIPT';

  /** Spoken provenance: { mode: 'voice', durationMs, provider }. Never the audio. */
  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
