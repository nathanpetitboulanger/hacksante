import { Component, OnInit, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { ApiService } from './services/api.service';
import {
  ChildProfileDto, ChildProfileDetailDto, ChildProfileCreateDto,
  IncidentDto, IncidentCreateDto,
  SupportInstructionDto, SupportInstructionCreateDto,
  SeverityLevel, OutcomeStatus, InstructionType
} from './models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  private api = inject(ApiService);
  private fb = new FormBuilder();

  // ---------- Static catalogues ----------
  readonly navTabs = [
    { id: 'identity',   step: '1', label: 'Child Identity' },
    { id: 'history',    step: '2', label: 'Incident History' },
    { id: 'analytics',  step: '3', label: 'Ranked Trends & Solutions' },
    { id: 'dos-donts',  step: '4', label: "DOs & DON'Ts" },
    { id: 'assessment', step: '5', label: 'Current Situation' },
    { id: 'inspector',  step: '6', label: 'SQL Data Inspector' }
  ] as const;

  readonly behaviourCatalogue = [
    'Agitation', 'Shouting', 'Refusing instructions', 'Hitting objects', 'Withdrawal'
  ];

  readonly interventionCatalogue = [
    'Quiet environment', 'Familiar activity', 'Calm verbal communication', 'Short distraction', 'Visual schedule check'
  ];

  readonly outcomeCatalogue: OutcomeStatus[] = [
    'Successful', 'Partially Successful', 'Ineffective', 'Adverse'
  ];

  readonly observationOptions = [
    { id: 'calm',        icon: '😊',  label: 'Calm & communicating normally',  sub: 'Baseline regulated state' },
    { id: 'agitated',    icon: '😟',  label: 'Restless or agitated',           sub: 'Early warning signs visible' },
    { id: 'shouting',    icon: '🗣️', label: 'Shouting or refusing',           sub: 'Escalating distress' },
    { id: 'withdrawing', icon: '🫣',  label: 'Withdrawing / avoiding',         sub: 'Sensory or social overload' },
    { id: 'aggressive',  icon: '⚠️',  label: 'Hitting objects / physical',     sub: 'High-intensity frustration' },
    { id: 'danger',      icon: '🚨',  label: 'Immediate danger',               sub: 'Safeguarding & safety first' }
  ];

  readonly environmentOptions = [
    { id: 'noise',   icon: '🔊', label: 'Noisy environment' },
    { id: 'change',  icon: '🔄', label: 'Unexpected change' },
    { id: 'waiting', icon: '⏳', label: 'Waiting or frustration' },
    { id: 'unknown', icon: '❓', label: 'Unknown trigger' }
  ];

  // ---------- UI State Signals ----------
  activeTab = signal<'identity' | 'history' | 'analytics' | 'dos-donts' | 'assessment' | 'inspector'>('identity');
  selectedChildId = signal<string | null>(null);
  severityFilter = signal<string>('ALL');
  toastMessage = signal<string | null>(null);
  loading = signal<boolean>(false);

  selectedObservation = signal<string>('agitated');
  selectedEnvironment = signal<string>('noise');

  // ---------- Modal State ----------
  showChildModal = signal<boolean>(false);
  editingChildId = signal<string | null>(null);

  showIncidentModal = signal<boolean>(false);
  editingIncidentId = signal<number | null>(null);
  selectedModalBehaviours = signal<string[]>(['Agitation']);

  showInstructionModal = signal<boolean>(false);
  editingInstructionId = signal<number | null>(null);

  pendingDelete = signal<{ entity: 'child' | 'incident' | 'instruction'; id: string | number; label: string } | null>(null);

  // ---------- Data Signals (loaded from API) ----------
  profiles = signal<ChildProfileDto[]>([]);
  currentChild = signal<ChildProfileDetailDto | null>(null);

  // ---------- Computed derived views ----------
  filteredIncidents = computed(() => {
    const child = this.currentChild();
    if (!child) return [];
    const filter = this.severityFilter();
    if (filter === 'ALL') return child.incidents;
    return child.incidents.filter(i => i.severity === filter);
  });

  doInstructions = computed(() =>
    (this.currentChild()?.instructions ?? []).filter(i => i.instructionType === 'DO')
  );

  dontInstructions = computed(() =>
    (this.currentChild()?.instructions ?? []).filter(i => i.instructionType === 'DONT')
  );

  rankedBehaviours = computed(() => this.currentChild()?.rankedBehaviours ?? []);
  rankedInterventions = computed(() => this.currentChild()?.rankedInterventions ?? []);

  maxBehaviourCount = computed(() => {
    const list = this.rankedBehaviours();
    return list.length > 0 ? Math.max(...list.map(b => b.count)) : 1;
  });

  // ---------- Reactive Forms ----------
  childForm: FormGroup = this.fb.group({
    firstName:          ['', Validators.required],
    lastName:           ['', Validators.required],
    dateOfBirth:        ['', Validators.required],
    communicationType:  ['', Validators.required],
    developmentalNotes: [''],
    knownConditions:    [''],
    knownTriggersSummary: [''],
    emergencyContactRef:['', Validators.required],
    carePlanReference:  [''],
    isActive:           [true]
  });

  incidentForm: FormGroup = this.fb.group({
    incidentDate:       ['', Validators.required],
    context:            ['', Validators.required],
    durationMinutes:    [15, [Validators.required, Validators.min(1)]],
    severity:           ['Medium', Validators.required],
    trigger:            ['Noisy environment', Validators.required],
    triggerConfirmed:   [true],
    description:        ['', Validators.required],
    interventionName:   ['Quiet environment', Validators.required],
    outcomeName:        ['Successful', Validators.required]
  });

  instructionForm: FormGroup = this.fb.group({
    instructionType: ['DO', Validators.required],
    priority:        ['High', Validators.required],
    instructionText: ['', Validators.required],
    source:          ['Clinical Care Plan', Validators.required],
    validatedBy:     ['', Validators.required]
  });

  // ---------- Lifecycle ----------
  ngOnInit(): void {
    this.loadProfiles();
  }

  // ---------- Data Loading ----------
  loadProfiles(): void {
    this.loading.set(true);
    this.api.getChildProfiles().subscribe({
      next: (list) => {
        this.profiles.set(list);
        if (list.length > 0) {
          const target = this.selectedChildId() && list.some(c => c.childId === this.selectedChildId())
            ? this.selectedChildId()!
            : list[0].childId;
          this.selectChild(target);
        } else {
          this.currentChild.set(null);
          this.selectedChildId.set(null);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.showToast('Failed to load child profiles from API. Is the backend running?');
      }
    });
  }

  selectChild(childId: string): void {
    this.selectedChildId.set(childId);
    this.severityFilter.set('ALL');
    this.loadChildDetail(childId);
  }

  loadChildDetail(childId: string): void {
    this.loading.set(true);
    this.api.getChildProfileDetail(childId).subscribe({
      next: (detail) => {
        this.currentChild.set(detail);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.showToast(`Failed to load detail for ${childId}`);
      }
    });
  }

  reloadAll(): void {
    this.loadProfiles();
    this.showToast('Reloaded all data from API');
  }

  // ---------- Helpers ----------
  formatDate(iso: string): string {
    if (!iso) return '';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return iso;
    const d = String(dt.getDate()).padStart(2, '0');
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${dt.getFullYear()}`;
  }

  avatarColors(childId: string): { bg: string; hair: string; shirt: string } {
    // Deterministic palette based on childId hash so each child keeps stable colours
    let hash = 0;
    for (let i = 0; i < childId.length; i++) hash = (hash * 31 + childId.charCodeAt(i)) >>> 0;
    const bgs   = ['#e0f2fe', '#fef3c7', '#ede9fe', '#dcfce7', '#fee2e2'];
    const hairs = ['#3b2314', '#4a2c18', '#1e293b', '#2d1b0e', '#5b3a1a'];
    const shirts = ['#0d9488', '#4f46e5', '#d97706', '#059669', '#dc2626'];
    return {
      bg:   bgs[hash % bgs.length],
      hair: hairs[hash % hairs.length],
      shirt: shirts[hash % shirts.length]
    };
  }

  showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => this.toastMessage.set(null), 3200);
  }

  onSeverityFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.severityFilter.set(target.value);
  }

  getSeverityBadgeClass(severity: SeverityLevel): string {
    switch (severity) {
      case 'High':   return 'bg-rose-100 text-rose-800 border border-rose-200';
      case 'Medium': return 'bg-amber-100 text-amber-800 border border-amber-200';
      case 'Low':    return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  }

  getOutcomeBadgeClass(outcome: string): string {
    switch (outcome) {
      case 'Successful':            return 'bg-emerald-100 text-emerald-800';
      case 'Partially Successful':  return 'bg-amber-100 text-amber-800';
      case 'Ineffective':           return 'bg-slate-200 text-slate-700';
      case 'Adverse':               return 'bg-rose-100 text-rose-800';
      default:                      return 'bg-slate-100 text-slate-700';
    }
  }

  // ---------- Live Guidance (computed locally from current child + UI state) ----------
  liveGuidance = computed(() => {
    const child = this.currentChild();
    if (!child) {
      return { headline: 'Loading…', summary: '', recommendedSteps: [], avoidSteps: [] };
    }
    const obs = this.selectedObservation();
    const env = this.selectedEnvironment();
    const topSolution = this.rankedInterventions()[0]?.name ?? 'Quiet environment';

    const envAdviceMap: Record<string, string> = {
      noise:   'Lower ambient noise immediately (close door, reduce voices, or step into a quiet side room).',
      change:  'Acknowledge the schedule change calmly in one sentence and state clearly what happens next.',
      waiting: 'Provide a clear visual/verbal timeframe and offer a familiar calming activity while waiting.',
      unknown: 'Keep demands minimal, maintain calm posture, and observe sensory surroundings before speaking.'
    };

    const obsHeadlineMap: Record<string, { headline: string; summary: string }> = {
      calm: {
        headline: `${child.firstName} is currently regulated`,
        summary: 'Maintain predictable routines and clear, single-step communication to prevent escalation.'
      },
      agitated: {
        headline: 'Early agitation detected — act now to prevent escalation',
        summary: `${child.firstName} is showing early stress signals. Reducing stimulation now can prevent a full crisis.`
      },
      shouting: {
        headline: 'De-escalate verbal distress without confrontation',
        summary: 'Avoid matching volume or debating. Create calm space and rely on proven low-demand strategies.'
      },
      withdrawing: {
        headline: 'Respect sensory withdrawal & reduce social pressure',
        summary: 'Do not force eye contact or repeated questions; allow quiet recovery time.'
      },
      aggressive: {
        headline: 'High-intensity frustration — prioritise space & calm containment',
        summary: `${child.firstName} has a history of physical frustration when overloaded. Keep safe personal distance.`
      }
    };

    const base = obsHeadlineMap[obs] ?? obsHeadlineMap['agitated'];

    return {
      headline: base.headline,
      summary: base.summary,
      recommendedSteps: [
        envAdviceMap[env],
        `Use ${child.firstName}'s #1 proven intervention: "${topSolution}".`,
        child.instructions.find(i => i.instructionType === 'DO')?.instructionText ?? 'Speak slowly and calmly.'
      ],
      avoidSteps: child.instructions
        .filter(i => i.instructionType === 'DONT')
        .slice(0, 2)
        .map(i => i.instructionText)
    };
  });

  // ==========================================
  // CRUD 1: CHILD PROFILES
  // ==========================================
  openChildModal(child: ChildProfileDto | null): void {
    if (child) {
      this.editingChildId.set(child.childId);
      this.childForm.patchValue({
        firstName:             child.firstName,
        lastName:              child.lastName,
        dateOfBirth:           this.toDateInput(child.dateOfBirth),
        communicationType:     child.communicationType,
        developmentalNotes:    child.developmentalNotes ?? '',
        knownConditions:       child.knownConditions ?? '',
        knownTriggersSummary:  child.knownTriggersSummary ?? child.knownTriggers.join(', '),
        emergencyContactRef:   child.emergencyContactRef,
        carePlanReference:     child.carePlanReference ?? '',
        isActive:              child.isActive
      });
    } else {
      this.editingChildId.set(null);
      this.childForm.reset({
        firstName: '',
        lastName: '',
        dateOfBirth: this.toDateInput(new Date().toISOString()),
        communicationType: 'Verbal (short, clear sentences)',
        developmentalNotes: 'Communication support and predictable transitions.',
        knownConditions: 'Fictional Demo Support Profile',
        knownTriggersSummary: 'Noise, Unexpected changes',
        emergencyContactRef: 'Authorised Carer Reference #EC-NEW',
        carePlanReference: `ICP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        isActive: true
      });
    }
    this.showChildModal.set(true);
  }

  saveChildProfile(): void {
    if (this.childForm.invalid) return;
    const v = this.childForm.value;
    const dto: ChildProfileCreateDto = {
      firstName:             v.firstName,
      lastName:              v.lastName,
      dateOfBirth:           new Date(v.dateOfBirth).toISOString(),
      communicationType:     v.communicationType,
      developmentalNotes:    v.developmentalNotes,
      knownConditions:       v.knownConditions,
      knownTriggersSummary:  v.knownTriggersSummary,
      emergencyContactRef:   v.emergencyContactRef,
      carePlanReference:     v.carePlanReference,
      isActive:              Boolean(v.isActive)
    };

    const editId = this.editingChildId();
    if (editId) {
      this.api.updateChildProfile(editId, dto).subscribe({
        next: () => {
          this.showChildModal.set(false);
          this.showToast(`Updated profile for ${v.firstName} ${v.lastName}`);
          this.loadProfiles();
        },
        error: () => this.showToast('Failed to update profile')
      });
    } else {
      this.api.createChildProfile(dto).subscribe({
        next: (created) => {
          this.showChildModal.set(false);
          this.showToast(`Created new child profile ${created.childId}`);
          this.loadProfiles();
        },
        error: () => this.showToast('Failed to create profile')
      });
    }
  }

  // ==========================================
  // CRUD 2: INCIDENTS
  // ==========================================
  openIncidentModal(inc: IncidentDto | null): void {
    if (inc) {
      this.editingIncidentId.set(inc.incidentId);
      this.selectedModalBehaviours.set([...inc.behaviours]);
      this.incidentForm.patchValue({
        incidentDate:     this.toDateInput(inc.incidentDate),
        context:          inc.context,
        durationMinutes:  inc.durationMinutes,
        severity:         inc.severity,
        trigger:          inc.primaryTrigger ?? 'Unknown',
        triggerConfirmed: inc.triggerConfirmed,
        description:      inc.description,
        interventionName: inc.interventions[0]?.interventionName ?? 'Quiet environment',
        outcomeName:      inc.interventions[0]?.outcomeName ?? 'Successful'
      });
    } else {
      this.editingIncidentId.set(null);
      this.selectedModalBehaviours.set(['Agitation']);
      this.incidentForm.reset({
        incidentDate: this.toDateInput(new Date().toISOString()),
        context: 'School activity',
        durationMinutes: 15,
        severity: 'Medium',
        trigger: 'Noisy environment',
        triggerConfirmed: true,
        description: '',
        interventionName: 'Quiet environment',
        outcomeName: 'Successful'
      });
    }
    this.showIncidentModal.set(true);
  }

  toggleIncidentBehaviour(behaviour: string): void {
    this.selectedModalBehaviours.update(list =>
      list.includes(behaviour) ? list.filter(b => b !== behaviour) : [...list, behaviour]
    );
  }

  saveIncident(): void {
    if (this.incidentForm.invalid || this.selectedModalBehaviours().length === 0) return;
    const v = this.incidentForm.value;
    const childId = this.selectedChildId();
    if (!childId) return;

    const dto: IncidentCreateDto = {
      childId,
      incidentDate: new Date(v.incidentDate).toISOString(),
      context: v.context,
      durationMinutes: Number(v.durationMinutes),
      severity: v.severity as SeverityLevel,
      description: v.description,
      behaviourNames: [...this.selectedModalBehaviours()],
      trigger: v.trigger,
      triggerConfirmed: Boolean(v.triggerConfirmed),
      interventionName: v.interventionName,
      outcomeName: v.outcomeName
    };

    const editId = this.editingIncidentId();
    if (editId !== null) {
      this.api.updateIncident(editId, dto).subscribe({
        next: () => {
          this.showIncidentModal.set(false);
          this.showToast(`Updated incident & recalculated rankings`);
          this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to update incident')
      });
    } else {
      this.api.createIncident(dto).subscribe({
        next: () => {
          this.showIncidentModal.set(false);
          this.showToast(`Recorded incident & recalculated rankings`);
          this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to create incident')
      });
    }
  }

  // ==========================================
  // CRUD 3: SUPPORT INSTRUCTIONS (DOs & DON'Ts)
  // ==========================================
  openInstructionModal(item: SupportInstructionDto | null, defaultType: InstructionType): void {
    if (item) {
      this.editingInstructionId.set(item.instructionId);
      this.instructionForm.patchValue({
        instructionType: item.instructionType,
        priority:        item.priority,
        instructionText: item.instructionText,
        source:          item.source,
        validatedBy:     item.validatedBy ?? ''
      });
    } else {
      this.editingInstructionId.set(null);
      this.instructionForm.reset({
        instructionType: defaultType,
        priority: 'High',
        instructionText: '',
        source: 'Clinical Care Plan',
        validatedBy: 'Behaviour Specialist'
      });
    }
    this.showInstructionModal.set(true);
  }

  saveInstruction(): void {
    if (this.instructionForm.invalid) return;
    const v = this.instructionForm.value;
    const childId = this.selectedChildId();
    if (!childId) return;

    const dto: SupportInstructionCreateDto = {
      childId,
      instructionType: v.instructionType,
      priority: v.priority,
      instructionText: v.instructionText,
      source: v.source,
      validatedBy: v.validatedBy,
      lastReviewedAt: new Date().toISOString()
    };

    const editId = this.editingInstructionId();
    if (editId !== null) {
      this.api.updateInstruction(editId, dto).subscribe({
        next: () => {
          this.showInstructionModal.set(false);
          this.showToast('Updated support instruction');
          this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to update instruction')
      });
    } else {
      this.api.createInstruction(dto).subscribe({
        next: () => {
          this.showInstructionModal.set(false);
          this.showToast(`Added new ${v.instructionType} rule`);
          this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to create instruction')
      });
    }
  }

  // ==========================================
  // CRUD 4: CURRENT OBSERVATIONS
  // ==========================================
  recordQuickObservation(): void {
    const childId = this.selectedChildId();
    if (!childId) return;
    const obsLabel = this.observationOptions.find(o => o.id === this.selectedObservation())?.label ?? 'Observation';
    const envLabel = this.environmentOptions.find(e => e.id === this.selectedEnvironment())?.label ?? 'Environment';
    const isDanger = this.selectedObservation() === 'danger';

    this.api.createObservation({
      childId,
      observedState: obsLabel,
      environmentContext: envLabel,
      isImmediateDanger: isDanger,
      recommendedGuidance: isDanger ? 'Immediate Safeguarding Protocol triggered' : this.liveGuidance().headline
    }).subscribe({
      next: () => {
        this.showToast(`Saved observation to dbo.CurrentObservations`);
        this.loadChildDetail(childId);
      },
      error: () => this.showToast('Failed to save observation')
    });
  }

  deleteObservation(obsId: number): void {
    const childId = this.selectedChildId();
    this.api.deleteObservation(obsId).subscribe({
      next: () => {
        this.showToast(`Removed observation #${obsId}`);
        if (childId) this.loadChildDetail(childId);
      },
      error: () => this.showToast('Failed to delete observation')
    });
  }

  // ==========================================
  // UNIFIED DELETE CONFIRMATION
  // ==========================================
  requestDelete(entity: 'child' | 'incident' | 'instruction', id: string | number, label: string): void {
    this.pendingDelete.set({ entity, id: String(id), label });
  }

  confirmDelete(): void {
    const del = this.pendingDelete();
    if (!del) return;
    const id = del.id;

    if (del.entity === 'child') {
      this.api.deleteChildProfile(String(id)).subscribe({
        next: () => {
          this.showToast(`Deleted child profile ${del.label}`);
          this.pendingDelete.set(null);
          this.loadProfiles();
        },
        error: () => this.showToast('Failed to delete profile')
      });
    } else if (del.entity === 'incident') {
      const childId = this.selectedChildId();
      this.api.deleteIncident(Number(id)).subscribe({
        next: () => {
          this.showToast(`Deleted incident & recalculated rankings`);
          this.pendingDelete.set(null);
          if (childId) this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to delete incident')
      });
    } else if (del.entity === 'instruction') {
      const childId = this.selectedChildId();
      this.api.deleteInstruction(Number(id)).subscribe({
        next: () => {
          this.showToast('Deleted support instruction');
          this.pendingDelete.set(null);
          if (childId) this.loadChildDetail(childId);
        },
        error: () => this.showToast('Failed to delete instruction')
      });
    }
  }

  // ---------- private helpers ----------
  private toDateInput(iso: string): string {
    if (!iso) return '';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
