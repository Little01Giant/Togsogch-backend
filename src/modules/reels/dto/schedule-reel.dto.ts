import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { DRIVE_FILE_ID_PATTERN, MAX_BULK_ITEMS, MAX_CAPTION_LENGTH } from '../reels.constants';

export class ScheduleReelDto {
  @ApiProperty({ example: 'hymd' })
  @IsString()
  @Matches(/^[a-z0-9]{2,30}$/, { message: 'account буруу байна.' })
  account: string;

  @ApiPropertyOptional({ description: 'Байхгүй бол fileName-ээр account-ийн Drive хавтаснаас олно.' })
  @IsOptional()
  @Matches(DRIVE_FILE_ID_PATTERN, { message: 'driveFileId буруу байна.' })
  driveFileId?: string;

  @ApiProperty({ example: 'd001_r1.mp4' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;

  @ApiProperty({ maxLength: MAX_CAPTION_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CAPTION_LENGTH)
  caption: string;

  @ApiProperty({ example: '2026-12-07T09:00', description: 'Улаанбаатарын цаг (UTC+8), эсвэл offset-той ISO 8601' })
  @IsString()
  @IsNotEmpty()
  scheduledAt: string;
}

export class BulkScheduleReelsDto {
  @ApiProperty({ type: [ScheduleReelDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BULK_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => ScheduleReelDto)
  items: ScheduleReelDto[];
}
