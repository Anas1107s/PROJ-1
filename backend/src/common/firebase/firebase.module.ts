import { Global, Module } from '@nestjs/common';
import { FirestoreDatasetService } from './firestore-dataset.service';

@Global()
@Module({
  providers: [FirestoreDatasetService],
  exports: [FirestoreDatasetService],
})
export class FirebaseModule {}
