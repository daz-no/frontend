import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { PortalIconsModule } from '../../../../../../../shared/components/portal-icons/portal-icons.module';
import { OrderItem } from '../../../../../services/order-creation.service';

@Component({
  selector: 'app-order-cart-list',
  standalone: true,
  imports: [FormsModule, PortalIconsModule],
  templateUrl: './order-cart-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './order-cart-list.component.css'
})
export class OrderCartListComponent {
  @Input() orderItems: OrderItem[] = [];
  @Input() supplierName = '';
  @Input() showCloseButton = true;
  @Output() itemUpdated = new EventEmitter<{index: number, newQty: number}>();
  @Output() itemRemoved = new EventEmitter<number>();
  @Output() closeClicked = new EventEmitter<void>();

  selectedLineItemIndex: number | null = null;

  selectLineItem(index: number): void {
    this.selectedLineItemIndex = index;
  }

  removeLineItem(index: number, event: Event): void {
    event.stopPropagation();
    this.itemRemoved.emit(index);
    if (this.selectedLineItemIndex === index) {
      this.selectedLineItemIndex = null;
    }
  }

  updateItemQuantity(index: number, newQty: number, event?: Event): void {
    if (event) event.stopPropagation();
    this.itemUpdated.emit({ index, newQty });
  }

  get orderTotal(): number {
    return this.orderItems.reduce((sum, item) => sum + item.estimatedTotal, 0);
  }

  formatCurrency(val: number): string {
    return `LKR ${(val || 0).toLocaleString()}`;
  }
}
