import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Module, Controller, Injectable, Get, Post, Patch, Delete, Body, Param, Query, ParseIntPipe, HttpCode, ValidationPipe, NotFoundException, BadRequestException } from '@nestjs/common';
import { TypeOrmModule, InjectRepository } from '@nestjs/typeorm';
import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Repository, ILike, MoreThanOrEqual, LessThanOrEqual, Between } from 'typeorm';
import { IsString, IsNotEmpty, IsOptional, IsDateString, MaxLength } from 'class-validator';

// ─── DATABASE MODEL ───────────────────────────────────────────────────────────
// This tells TypeORM how the "events" table looks in PostgreSQL

@Entity('events')
class Event {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'timestamptz', name: 'from_date' })
  from: Date;

  @Column({ type: 'timestamptz', name: 'to_date' })
  to: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

// ─── INPUT VALIDATION ─────────────────────────────────────────────────────────
// These classes define what data is allowed to come in from the client

class CreateEventDto {
  @IsNotEmpty({ message: 'Name is required' })
  @IsString()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty({ message: 'Start date is required' })
  @IsDateString({}, { message: 'from must be a valid date' })
  from: string;

  @IsNotEmpty({ message: 'End date is required' })
  @IsDateString({}, { message: 'to must be a valid date' })
  to: string;
}

class UpdateEventDto {
  @IsOptional() @IsString() @MaxLength(255) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

// ─── SERVICE ──────────────────────────────────────────────────────────────────
// All the database logic lives here

@Injectable()
class EventsService {
  constructor(
    @InjectRepository(Event)
    private repo: Repository<Event>,
  ) {}

  // Get all events, optionally filtered by name or date range
  getAll(name?: string, dateFrom?: string, dateTo?: string) {
    const where: any = {};

    if (name) where.name = ILike(`%${name}%`);

    if (dateFrom && dateTo) where.from = Between(new Date(dateFrom), new Date(dateTo));
    else if (dateFrom)      where.from = MoreThanOrEqual(new Date(dateFrom));
    else if (dateTo)        where.from = LessThanOrEqual(new Date(dateTo));

    return this.repo.find({ where, order: { from: 'ASC' } });
  }

  // Get one event by id, throw 404 if not found
  async getOne(id: number) {
    const event = await this.repo.findOne({ where: { id } });
    if (!event) throw new NotFoundException(`Event #${id} not found`);
    return event;
  }

  // Create a new event
  async create(dto: CreateEventDto) {
    if (new Date(dto.to) <= new Date(dto.from)) {
      throw new BadRequestException('End date must be after start date');
    }

    const event = this.repo.create({
      name: dto.name,
      description: dto.description ?? null,
      from: new Date(dto.from),
      to: new Date(dto.to),
    });

    return this.repo.save(event);
  }

  // Update an existing event (only the fields that are sent)
  async update(id: number, dto: UpdateEventDto) {
    const event = await this.getOne(id);

    const newFrom = dto.from ? new Date(dto.from) : event.from;
    const newTo   = dto.to   ? new Date(dto.to)   : event.to;

    if (newTo <= newFrom) {
      throw new BadRequestException('End date must be after start date');
    }

    event.name        = dto.name        ?? event.name;
    event.description = dto.description ?? event.description;
    event.from        = newFrom;
    event.to          = newTo;

    return this.repo.save(event);
  }

  // Delete an event
  async delete(id: number) {
    const event = await this.getOne(id);
    await this.repo.remove(event);
  }
}

// ─── CONTROLLER ───────────────────────────────────────────────────────────────
// Maps HTTP requests to service methods

@Controller('api/events')
class EventsController {
  constructor(private svc: EventsService) {}

  @Get()
  getAll(
    @Query('name') name?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.svc.getAll(name, dateFrom, dateTo);
  }

  @Get(':id')
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.svc.getOne(id);
  }

  @Post()
  @HttpCode(201)
  create(@Body() dto: CreateEventDto) {
    return this.svc.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEventDto) {
    return this.svc.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.svc.delete(id);
  }
}

// ─── MODULE ───────────────────────────────────────────────────────────────────

@Module({
  imports: [TypeOrmModule.forFeature([Event])],
  controllers: [EventsController],
  providers: [EventsService],
})
class EventsModule {}

// ─── ROOT MODULE ──────────────────────────────────────────────────────────────

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host:     process.env.DB_HOST     || 'localhost',
      port:     Number(process.env.DB_PORT) || 5432,
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME     || 'events_db',
      entities: [Event],
      synchronize: true, // auto-creates table on startup
    }),
    EventsModule,
  ],
})
class AppModule {}

// ─── START ────────────────────────────────────────────────────────────────────

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  await app.listen(process.env.PORT || 3000);
  console.log(`Server running on http://localhost:${process.env.PORT || 3000}`);
}

bootstrap();