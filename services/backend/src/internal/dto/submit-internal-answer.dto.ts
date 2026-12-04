import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class SubmitInternalAnswerDto {
  /**
   * QuestionVersion id — runtime answers must reference the frozen
   * pipeline snapshot (QuestionVersion), never the mutable Question.
   */
  @IsString()
  @IsNotEmpty()
  questionId: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  /**
   * TEXT (typed by the candidate) or TRANSCRIPT (confirmed speech). The voice
   * flow passes TRANSCRIPT; everything else keeps the text default.
   */
  @IsIn(['TEXT', 'TRANSCRIPT'])
  @IsOptional()
  type?: 'TEXT' | 'TRANSCRIPT';

  /** Spoken provenance: { mode: 'voice', durationMs, provider }. Never audio. */
  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
