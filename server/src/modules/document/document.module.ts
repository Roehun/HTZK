import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { OrgModule } from '../org/org.module';
import { SystemModule } from '../system/system.module';
import { DocumentAccessService } from './document-access.service';
import { DocumentCategoryService } from './document-category.service';
import { DocumentCategoryController, DocumentController } from './document.controller';
import { DocumentStoreService } from './document-store.service';
import { DocumentService } from './document.service';
import { DocumentCategory } from './entities/document-category.entity';
import { DocumentFile } from './entities/document-file.entity';
import { DocumentGrant } from './entities/document-grant.entity';
import { DocumentReadLog } from './entities/document-read-log.entity';
import { Document } from './entities/document.entity';
import { FavoriteDocument } from './entities/favorite-document.entity';
import { EmployeeDocumentService } from './document-employee.service';
import { DocumentFileController, EmployeeDocumentController } from './employee-document.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Document,
      DocumentCategory,
      DocumentFile,
      DocumentGrant,
      DocumentReadLog,
      FavoriteDocument,
      Employee,
      Department,
    ]),
    AuthModule,
    OrgModule,
    SystemModule,
  ],
  controllers: [DocumentCategoryController, DocumentController, EmployeeDocumentController, DocumentFileController],
  providers: [DocumentCategoryService, DocumentService, DocumentAccessService, DocumentStoreService, EmployeeDocumentService],
  exports: [DocumentService, DocumentAccessService],
})
export class DocumentModule {}
