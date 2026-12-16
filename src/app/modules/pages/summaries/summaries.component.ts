import { Component, inject, OnInit } from '@angular/core';
import { TagStorageService } from '../../../services/tag-storage.service';
import { MoneyEntryStorageService } from '../../../services/money-entry-storage.service';
import { CategoryStorageService } from '../../../services/category-storage.service';
import { Category } from '../../entities/category';
import { MoneyEntry } from '../../entities/money-entry';
import { Tag } from '../../entities/tag';

interface ChartItem {
  id: number;
  name: string;
  color: string;
  total: number;
  width: number;
}

interface MonthSummary {
  month: string;
  label: string;
  income: number;
  expense: number;
  incomeWidth: number;
  expenseWidth: number;
}

@Component({
  selector: 'app-summaries',
  imports: [],
  templateUrl: './summaries.component.html',
  styleUrl: './summaries.component.scss'
})
export class SummariesComponent implements OnInit {
  private readonly currencyFormatter = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
  private readonly monthFormatter = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    year: 'numeric'
  });

  tagStorageService = inject(TagStorageService);
  moneyEntryStorageService = inject(MoneyEntryStorageService);
  categoryStorageService = inject(CategoryStorageService);

  entries: MoneyEntry[] = [];
  baseEntries: MoneyEntry[] = [];
  selectedMonths: string[] = [];
  months: string[] = [];
  categories: Category[] = [];
  tags: Tag[] = [];
  incomeTotal = 0;
  expenseTotal = 0;
  uncategorizedCount = 0;
  categoryChart: ChartItem[] = [];
  tagChart: ChartItem[] = [];
  monthlyChart: MonthSummary[] = [];

  get allMonthsSelected(): boolean {
    return this.months.length > 0 && this.selectedMonths.length === this.months.length;
  }

  get balance(): number {
    return this.incomeTotal - this.expenseTotal;
  }

  ngOnInit(): void {
    this.baseEntries = this.moneyEntryStorageService.getEntries();
    this.categories = this.categoryStorageService.getCategories();
    this.tags = this.tagStorageService.getTags();
    this.months = [...new Set(this.baseEntries.map(entry => entry.date.slice(0, 7)))].sort().reverse();
    this.selectedMonths = [...this.months];
    this.updateSummary();
  }

  changeMonth(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value === 'all') {
      this.selectedMonths = input.checked ? [...this.months] : [];
    } else if (input.checked) {
      if (!this.selectedMonths.includes(input.value)) {
        this.selectedMonths = [...this.selectedMonths, input.value];
      }
    } else {
      this.selectedMonths = this.selectedMonths.filter(month => month !== input.value);
    }
    this.updateSummary();
  }

  formatMonth(month: string): string {
    const [year, monthNumber] = month.split('-').map(Number);
    return this.monthFormatter.format(new Date(year, monthNumber - 1, 1));
  }

  formatCurrency(value: number): string {
    return this.currencyFormatter.format(value);
  }

  private updateSummary(): void {
    this.entries = this.baseEntries.filter(entry => this.selectedMonths.includes(entry.date.slice(0, 7)));
    const categoryById = new Map(this.categories.map(category => [category.id, category]));
    const incomeEntries = this.entries.filter(entry => categoryById.get(entry.categoryId)?.type === 'income');
    const expenseEntries = this.entries.filter(entry => categoryById.get(entry.categoryId)?.type === 'expense');
    this.incomeTotal = this.sum(incomeEntries);
    this.expenseTotal = this.sum(expenseEntries);
    this.uncategorizedCount = this.entries.length - incomeEntries.length - expenseEntries.length;

    this.categoryChart = this.makeChart(this.categories
      .filter(category => category.type === 'expense')
      .map(category => ({
        id: category.id,
        name: category.name,
        color: category.color,
        total: this.sum(expenseEntries.filter(entry => entry.categoryId === category.id))
      })));

    this.tagChart = this.makeChart(this.tags.map(tag => ({
      id: tag.id,
      name: tag.name,
      color: tag.color,
      total: this.sum(expenseEntries.filter(entry => entry.tagIds.includes(tag.id)))
    })));

    const monthlyTotals = this.months
      .filter(month => this.selectedMonths.includes(month))
      .map(month => ({
        month,
        label: this.formatMonth(month),
        income: this.sum(incomeEntries.filter(entry => entry.date.startsWith(month))),
        expense: this.sum(expenseEntries.filter(entry => entry.date.startsWith(month)))
      }));
    const maxMonthlyTotal = Math.max(0, ...monthlyTotals.flatMap(month => [month.income, month.expense]));
    this.monthlyChart = monthlyTotals.map(month => ({
      ...month,
      incomeWidth: maxMonthlyTotal ? month.income / maxMonthlyTotal * 100 : 0,
      expenseWidth: maxMonthlyTotal ? month.expense / maxMonthlyTotal * 100 : 0
    }));
  }

  private sum(entries: MoneyEntry[]): number {
    return entries.reduce((total, entry) => total + entry.value, 0);
  }

  private makeChart(items: Array<Omit<ChartItem, 'width'>>): ChartItem[] {
    const visibleItems = items.filter(item => item.total > 0).sort((a, b) => b.total - a.total);
    const max = visibleItems[0]?.total ?? 0;
    return visibleItems.map(item => ({ ...item, width: item.total / max * 100 }));
  }
}
