import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { InterviewMode } from '@prisma/client';

export class CreateJobPostingDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  pipelineId?: string;

  /**
   * How this job's interview may be answered: TEXT (default), VOICE, or CHOICE
   * (the candidate picks). Typing stays available in every mode.
   */
  @IsEnum(InterviewMode)
  @IsOptional()
  interviewMode?: InterviewMode;
}
