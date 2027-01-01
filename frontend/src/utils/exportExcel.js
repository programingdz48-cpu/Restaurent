import ExcelJS from 'exceljs';

const HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF2A1B3D' }
};

const TITLE_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF3E8FF' }
};

const ZEBRA_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' }
};

const TOTAL_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFECFDF5' }
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
};

function styleHeaderRow(row) {
  row.height = 26;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function styleDataRow(row, idx, alignMap = {}) {
  row.height = 22;
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    if (idx % 2 === 1) {
      cell.fill = ZEBRA_FILL;
    }
    cell.font = { size: 11, color: { argb: 'FF1E293B' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: alignMap[colNumber] || 'center'
    };
    cell.border = THIN_BORDER;
  });
}

function triggerDownload(buffer, filename) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportReportsToExcel({
  t,
  language,
  getLocalizedName,
  reports,
  reportPeriod,
  allProducts,
  dailyRows,
  ingredientRows,
  totalOrders,
  totalRevenue,
  totalItemsSold,
  totalIngredientCost
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RestoFlow';
  workbook.created = new Date();

  const isRtl = language === 'ar';
  const currency = t('currency');
  const rangeTag =
    reports?.start_date && reports?.end_date
      ? `${reports.start_date}_to_${reports.end_date}`
      : reportPeriod || 'all';

  // --- SHEET 1: SUMMARY & PRODUCTS ---
  const prodSheet = workbook.addWorksheet(isRtl ? 'المبيعات والملخص' : 'Summary & Products', {
    views: [{ rightToLeft: isRtl }]
  });
  prodSheet.columns = [
    { key: 'c1', width: 34 },
    { key: 'c2', width: 22 },
    { key: 'c3', width: 22 },
    { key: 'c4', width: 20 }
  ];

  const titleRow = prodSheet.addRow([`RestoFlow — ${t('analytics')} (${rangeTag})`]);
  titleRow.height = 30;
  prodSheet.mergeCells('A1:D1');
  titleRow.getCell(1).fill = TITLE_FILL;
  titleRow.getCell(1).font = { bold: true, size: 13, color: { argb: 'FF2A1B3D' } };
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  titleRow.getCell(1).border = THIN_BORDER;

  prodSheet.addRow([]);

  const summaryHeader = prodSheet.addRow([
    t('total_orders'),
    `${t('total_revenue')} (${currency})`,
    t('total_items_sold'),
    `${t('total_ingredients_cost')} (${currency})`
  ]);
  styleHeaderRow(summaryHeader);

  const summaryValues = prodSheet.addRow([
    totalOrders,
    Math.round(totalRevenue),
    totalItemsSold,
    Math.round(totalIngredientCost)
  ]);
  summaryValues.height = 24;
  summaryValues.eachCell((cell) => {
    cell.fill = TOTAL_FILL;
    cell.font = { bold: true, size: 12, color: { argb: 'FF065F46' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = THIN_BORDER;
    cell.numFmt = '#,##0';
  });

  prodSheet.addRow([]);

  const prodSectionTitle = prodSheet.addRow([t('all_products_consumption')]);
  prodSectionTitle.height = 24;
  prodSheet.mergeCells(`A${prodSectionTitle.number}:D${prodSectionTitle.number}`);
  prodSectionTitle.getCell(1).font = { bold: true, size: 12, color: { argb: 'FF2A1B3D' } };
  prodSectionTitle.getCell(1).alignment = { vertical: 'middle', horizontal: isRtl ? 'right' : 'left' };

  const prodHeader = prodSheet.addRow([
    t('product_name'),
    t('qty_sold'),
    `${t('revenue_col')} (${currency})`,
    t('sales_share')
  ]);
  styleHeaderRow(prodHeader);

  allProducts.forEach((p, idx) => {
    const rev = Math.round(Number(p.revenue || 0));
    const share = totalRevenue > 0 ? Number(p.revenue || 0) / totalRevenue : 0;
    const row = prodSheet.addRow([
      getLocalizedName(p),
      Number(p.quantity || 0),
      rev,
      share
    ]);
    styleDataRow(row, idx, { 1: isRtl ? 'right' : 'left' });
    row.getCell(2).numFmt = '#,##0';
    row.getCell(3).numFmt = '#,##0';
    row.getCell(4).numFmt = '0.0%';
  });

  // --- SHEET 2: DAILY BREAKDOWN ---
  if (dailyRows.length > 0) {
    const dailySheet = workbook.addWorksheet(isRtl ? 'الاستهلاك اليومي' : 'Daily Breakdown', {
      views: [{ rightToLeft: isRtl }]
    });
    dailySheet.columns = [
      { key: 'date', width: 20 },
      { key: 'orders', width: 18 },
      { key: 'items', width: 20 },
      { key: 'revenue', width: 22 }
    ];

    const dHeader = dailySheet.addRow([
      t('date_col'),
      t('orders_count_col'),
      t('items_sold_col'),
      `${t('revenue_col')} (${currency})`
    ]);
    styleHeaderRow(dHeader);

    let sumOrders = 0;
    let sumItems = 0;
    let sumRev = 0;

    dailyRows.forEach((d, idx) => {
      const ordCount = Number(d.orders_count || 0);
      const itemCount = Number(d.items_sold || 0);
      const rev = Math.round(Number(d.revenue || 0));
      sumOrders += ordCount;
      sumItems += itemCount;
      sumRev += rev;

      const row = dailySheet.addRow([String(d.date || ''), ordCount, itemCount, rev]);
      styleDataRow(row, idx);
      row.getCell(2).numFmt = '#,##0';
      row.getCell(3).numFmt = '#,##0';
      row.getCell(4).numFmt = '#,##0';
    });

    const totalRow = dailySheet.addRow([t('total'), sumOrders, sumItems, sumRev]);
    totalRow.height = 24;
    totalRow.eachCell((cell) => {
      cell.fill = TOTAL_FILL;
      cell.font = { bold: true, size: 11, color: { argb: 'FF065F46' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    });
    totalRow.getCell(2).numFmt = '#,##0';
    totalRow.getCell(3).numFmt = '#,##0';
    totalRow.getCell(4).numFmt = '#,##0';
  }

  // --- SHEET 3: INGREDIENTS CONSUMPTION ---
  if (ingredientRows.length > 0) {
    const ingSheet = workbook.addWorksheet(isRtl ? 'استهلاك المواد' : 'Ingredients Consumption', {
      views: [{ rightToLeft: isRtl }]
    });
    ingSheet.columns = [
      { key: 'name', width: 30 },
      { key: 'unit', width: 14 },
      { key: 'orders', width: 18 },
      { key: 'manual', width: 18 },
      { key: 'total', width: 20 },
      { key: 'cost', width: 22 }
    ];

    const iHeader = ingSheet.addRow([
      t('ingredient_name'),
      t('unit'),
      t('used_from_orders'),
      t('used_manual_col'),
      t('total_used_col'),
      `${t('total_cost_col')} (${currency})`
    ]);
    styleHeaderRow(iHeader);

    ingredientRows.forEach((ing, idx) => {
      const row = ingSheet.addRow([
        getLocalizedName(ing),
        ing.unit,
        Number(ing.used_from_orders || 0),
        Number(ing.used_manual || 0),
        Number(ing.total_used || 0),
        Math.round(Number(ing.total_cost || 0))
      ]);
      styleDataRow(row, idx, { 1: isRtl ? 'right' : 'left' });
      row.getCell(6).numFmt = '#,##0';
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer, `restoflow_report_${rangeTag}.xlsx`);
}

export async function exportInventoryToExcel({
  t,
  language,
  rows,
  periodTag
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RestoFlow';
  workbook.created = new Date();

  const isRtl = language === 'ar';
  const currency = t('currency');

  const sheet = workbook.addWorksheet(isRtl ? 'المخزون' : 'Inventory', {
    views: [{ rightToLeft: isRtl }]
  });
  sheet.columns = [
    { key: 'name', width: 30 },
    { key: 'unit', width: 12 },
    { key: 'price', width: 20 },
    { key: 'stock', width: 18 },
    { key: 'consumed', width: 18 },
    { key: 'cost', width: 20 },
    { key: 'status', width: 18 }
  ];

  const header = sheet.addRow([
    t('ingredient_name'),
    t('unit'),
    `${t('purchase_price')} (${currency})`,
    t('stock_remaining'),
    t('consumed_in_period'),
    `${t('total_cost_col')} (${currency})`,
    t('status')
  ]);
  styleHeaderRow(header);

  rows.forEach((ing, idx) => {
    const name = isRtl ? ing.name_ar : language === 'fr' ? ing.name_fr : ing.name_en;
    const statusLabel = ing.is_out_of_stock
      ? t('out_of_stock')
      : ing.is_low_stock
      ? t('low_stock')
      : t('in_stock');

    const row = sheet.addRow([
      name,
      ing.unit,
      Math.round(Number(ing.purchase_price || 0)),
      Number(Number(ing.stock || 0).toFixed(2)),
      Number(Number(ing.used_today || 0).toFixed(2)),
      Math.round(Number(ing.cost_today || 0)),
      statusLabel
    ]);
    styleDataRow(row, idx, { 1: isRtl ? 'right' : 'left' });
    row.getCell(3).numFmt = '#,##0';
    row.getCell(6).numFmt = '#,##0';
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer, `restoflow_inventory_${periodTag}.xlsx`);
}
