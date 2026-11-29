import { AuthService } from '../../../application/services/auth.service';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DataService } from '../../../application/services/data.service';
import { IncidentReport } from '../../../domain/models/incident.model';

interface PhotoItem {
  file: File;
  url: string;
}

@Component({
  selector: 'app-reporte',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reporte.component.html',
})
export class ReporteComponent implements OnDestroy, OnInit {
  // Dependencias y estado de la vista

  private changeDetector = inject(ChangeDetectorRef);

  auth = inject(AuthService);
  assisted = false;
  dataService = inject(DataService);
  private router = inject(Router);

  category = '';
  location = '';
  urgency = 'Media';
  reference = '';
  description = '';
  reporterName = '';
  reporterLink = '';

  photos: PhotoItem[] = [];
  photoError = '';
  formGeneralError = '';
  createdCodePendingPhotos = '';
  pendingPhotoUploadToken?: string;
  failedPhotoNames: string[] = [];
  isSubmitting = false;
  catalogsLoading = !this.dataService.demoMode;
  catalogsError = '';
  isDragging = false;

  errors: { category?: string; location?: string; description?: string } = {};

  async ngOnInit(): Promise<void> {
    if (this.dataService.demoMode) return;
    try { await this.dataService.loadCatalogs(); }
    catch { this.catalogsError = 'No se pudieron cargar las categorías y ubicaciones de la API. Reintenta para volver a consultar.'; }
    finally { this.catalogsLoading = false; this.changeDetector.markForCheck(); }
  }

  async retryCatalogs(): Promise<void> {
    this.catalogsLoading = true; this.catalogsError = ''; this.changeDetector.markForCheck();
    try { await this.dataService.loadCatalogs(); }
    catch { this.catalogsError = 'No se pudieron cargar las categorías y ubicaciones de la API. Reintenta para volver a consultar.'; }
    finally { this.catalogsLoading = false; this.changeDetector.markForCheck(); }
  }

  ngOnDestroy(): void {
    this.clearPhotoUrls();
  }

  private clearPhotoUrls(): void {
    this.photos.forEach((p) => URL.revokeObjectURL(p.url));
  }

  onDragEnter(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = true;
  }

  onDragOver(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = false;
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = false;
    if (e.dataTransfer?.files) {
      this.handleFiles(e.dataTransfer.files);
    }
  }

  onFileSelected(e: Event): void {
    const input = e.target as HTMLInputElement;
    if (input.files) {
      this.handleFiles(input.files);
      input.value = '';
    }
  }

  //RF-03: Carga opcional de 1 a 3 evidencias fotográficas en formato JPG o PNG de hasta 5 MB (5 MiB) cada una
  private handleFiles(fileList: FileList): void {
    const incoming = Array.from(fileList);
    const errors: string[] = [];
    const valid: File[] = [];

    for (const f of incoming) {
      if (!['image/jpeg', 'image/png'].includes(f.type)) {
        errors.push(`${f.name}: solo JPG y PNG.`);
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        errors.push(`${f.name}: supera 5 MB.`);
        continue;
      }
      valid.push(f);
    }

    if (this.photos.length + valid.length > 3) {
      errors.push(
        'Puedes adjuntar hasta 3 fotografías. No se agregó esta selección; elige menos imágenes.',
      );
    } else {
      for (const file of valid) {
        this.photos.push({
          file,
          url: URL.createObjectURL(file),
        });
      }
    }

    this.photoError = errors.join(' ');
  }

  removePhoto(index: number): void {
    URL.revokeObjectURL(this.photos[index].url);
    this.photos.splice(index, 1);
    this.photoError = '';
  }

  resetForm(): void {
    this.clearPhotoUrls();
    this.photos = [];
    this.category = '';
    this.location = '';
    this.urgency = 'Media';
    this.reference = '';
    this.description = '';
    this.reporterName = '';
    this.reporterLink = '';
    this.errors = {};
    this.photoError = '';
    this.formGeneralError = '';
    this.createdCodePendingPhotos = '';
    this.pendingPhotoUploadToken = undefined;
    this.failedPhotoNames = [];
  }

  async retryPendingPhotos(): Promise<void> {
    if (!this.createdCodePendingPhotos || this.isSubmitting) return;
    this.isSubmitting = true;
    this.formGeneralError = '';
    try {
      const filesToRetry = this.photos
        .filter((p) => this.failedPhotoNames.includes(p.file.name))
        .map((p) => p.file);
      const stillFailed = await this.dataService.uploadReportPhotos(
        this.createdCodePendingPhotos,
        filesToRetry.length > 0 ? filesToRetry : this.photos.map((p) => p.file),
        this.pendingPhotoUploadToken
      );
      if (stillFailed.length > 0) {
        this.failedPhotoNames = stillFailed;
        this.formGeneralError = `El reporte ${this.createdCodePendingPhotos} ya está guardado, pero sigue fallando la subida de: ${stillFailed.join(', ')}.`;
      } else {
        const code = this.createdCodePendingPhotos;
        this.createdCodePendingPhotos = '';
        this.failedPhotoNames = [];
        this.router.navigate(['/confirmacion'], { queryParams: { codigo: code } });
      }
    } finally {
      this.isSubmitting = false;
      this.changeDetector.markForCheck();
    }
  }

  //RF-02: Registro directo sin cuenta exigiendo categoría, ubicación y descripción de al menos 20 caracteres
  //conserva los datos válidos ante errores de validación
  async submitReport(): Promise<void> {
    try {
      if (this.isSubmitting) return;
      if (!this.dataService.demoMode && (this.catalogsLoading || this.catalogsError || !this.dataService.categories.length || !this.dataService.locations.length)) return;

      this.errors = {
        category: !this.dataService.categories.includes(this.category)
          ? 'Selecciona una categoría.'
          : '',
        location: !this.dataService.locations.some((l) => l.id === this.location)
          ? 'Selecciona una ubicación.'
          : '',
        description:
          this.description.trim().length < 20
            ? 'Describe el problema con al menos 20 caracteres.'
            : '',
      };

      if (this.errors.category || this.errors.location || this.errors.description) {
        // Enfocar el primer campo invalido sin descartar los datos validos
        const firstId = this.errors.category
          ? 'category'
          : this.errors.location
            ? 'location'
            : 'description';
        document.getElementById(firstId)?.focus();
        return;
      }

      this.isSubmitting = true;
      this.formGeneralError = '';

      try {
        const date = new Date().toISOString();
        const bytes = crypto.getRandomValues(new Uint8Array(6));
        const localCode =
          'UES' +
          Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();

        const record: IncidentReport = {
          code: localCode,
          created: date,
          state: this.dataService.states[0],
          category: this.category,
          location: this.location,
          urgency: this.urgency,
          reference: this.reference.trim(),
          description: this.description.trim(),
          reporterName: this.reporterName.trim(),
          reporterLink: this.reporterLink,
          photos: this.photos.map((p) => p.file),
          history: [
            {
              date,
              state: this.dataService.states[0],
              note: 'Reporte registrado. Pendiente de evaluación por la unidad responsable.',
            },
          ],
          sample: false,
          ownerId: this.auth.user()?.id,
          requesterArea:
            this.assisted && ['Jefatura', 'Ordenanza'].includes(this.auth.user()?.profile || '')
              ? this.auth.user()?.area
              : undefined,
        };

        const code = await this.dataService.saveReport(record) as string;
        this.router.navigate(['/confirmacion'], { queryParams: { codigo: code } });
      } catch (err: any) {
        if (err?.createdCode) {
          this.createdCodePendingPhotos = err.createdCode;
          this.pendingPhotoUploadToken = err.photoUploadToken;
          this.failedPhotoNames = err.failedPhotos ?? [];
          this.formGeneralError = err.message;
          return;
        }
        const status = err?.status;
        this.formGeneralError = status === 400
          ? 'La API rechazó algunos datos del reporte (400). Revísalos e intenta de nuevo.'
          : status === 409
            ? 'El reporte entró en conflicto con un registro existente (409). Intenta de nuevo.'
            : status === 0
              ? 'No se pudo conectar con la API. Tus datos siguen en el formulario.'
              : 'No se pudo guardar el reporte. Tus datos siguen en el formulario.';
      } finally {
        this.isSubmitting = false;
      }
    } finally {
      this.changeDetector.markForCheck();
    }
  }
}
