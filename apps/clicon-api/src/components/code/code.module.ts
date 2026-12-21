import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import CodeSchema from '../../schemas/Code.model';
import { CodeService } from './code.service';

@Module({
	imports: [MongooseModule.forFeature([{ name: 'Code', schema: CodeSchema }])],
	providers: [CodeService],
	exports: [CodeService],
})
export class CodeModule {}
