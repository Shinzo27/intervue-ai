import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { InterviewMode } from '@prisma/client';

export class UpdateJobPostingDto {
  @IsEnum(InterviewMode)
  @IsOptional()
  interviewMode?: InterviewMode;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  pipelineId?: string;
}
