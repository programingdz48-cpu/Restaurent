use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct UserDto {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CategoryDto {
    pub id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub station: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RecipeIngredientDto {
    pub ingredient_id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub quantity: f64,
    pub unit: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DishRecipeItemDto {
    pub ingredient_id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub quantity: f64,
    pub unit: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub purchase_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost_per_serving: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DishRecipeResponseDto {
    pub dish_id: i64,
    pub dish_name_en: String,
    pub dish_name_ar: String,
    pub dish_name_fr: String,
    pub dish_price: f64,
    pub estimated_cost: f64,
    pub margin: f64,
    pub recipes: Vec<DishRecipeItemDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DishDto {
    pub id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub price: f64,
    pub image_url: Option<String>,
    pub is_available: bool,
    pub category_id: i64,
    pub station: String,
    pub ingredients: Vec<RecipeIngredientDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct IngredientDto {
    pub id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub stock: f64,
    pub unit: String,
    pub min_threshold: f64,
    pub purchase_price: f64,
    pub is_low_stock: bool,
    pub is_out_of_stock: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub used_today: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost_today: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct InventoryLogDto {
    pub id: i64,
    pub ingredient_id: i64,
    pub ingredient_name_en: String,
    pub ingredient_name_ar: String,
    pub ingredient_name_fr: String,
    pub quantity_changed: f64,
    pub action: String,
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DailySummaryIngredientDto {
    pub id: i64,
    pub name_ar: String,
    pub name_en: String,
    pub name_fr: String,
    pub stock: f64,
    pub unit: String,
    pub purchase_price: f64,
    pub used_today: f64,
    pub cost_today: f64,
    pub is_low_stock: bool,
    pub is_out_of_stock: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct DailyInventorySummaryDto {
    pub period: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub total_daily_cost: f64,
    pub items_used_count: usize,
    pub total_ingredients_count: usize,
    pub low_stock_count: usize,
    pub out_of_stock_count: usize,
    pub ingredients: Vec<DailySummaryIngredientDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderItemDto {
    pub id: i64,
    pub dish_id: i64,
    pub dish_name_en: String,
    pub dish_name_ar: String,
    pub dish_name_fr: String,
    pub dish_image: String,
    pub station: String,
    pub ingredients: Vec<RecipeIngredientDto>,
    pub quantity: i64,
    pub price: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderDto {
    pub id: i64,
    pub table_id: Option<i64>,
    pub table_number: Option<i64>,
    pub order_number: String,
    pub status: String,
    pub order_type: String,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub customer_name: Option<String>,
    pub total_amount: f64,
    pub tax: f64,
    pub discount: f64,
    pub payment_method: Option<String>,
    pub created_at: Option<String>,
    pub items: Vec<OrderItemDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RestaurantTableDto {
    pub id: i64,
    pub table_number: i64,
    pub capacity: i64,
    pub status: String,
    pub current_order_id: Option<i64>,
    pub current_order: Option<OrderDto>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BestSellerDto {
    pub id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub quantity: i64,
    pub revenue: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DailyBreakdownDto {
    pub date: String,
    pub orders_count: i64,
    pub items_sold: i64,
    pub revenue: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct PeriodIngredientConsumptionDto {
    pub id: i64,
    pub name_en: String,
    pub name_ar: String,
    pub name_fr: String,
    pub unit: String,
    pub purchase_price: f64,
    pub used_from_orders: f64,
    pub used_manual: f64,
    pub total_used: f64,
    pub total_cost: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReportsSummaryDto {
    pub total_orders: i64,
    pub total_revenue: f64,
    pub total_items_sold: i64,
    pub average_order_value: f64,
    pub total_ingredient_cost: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReportsResponseDto {
    pub period: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub best_sellers: Vec<BestSellerDto>,
    pub product_consumption: Vec<BestSellerDto>,
    pub daily_breakdown: Vec<DailyBreakdownDto>,
    pub ingredient_consumption: Vec<PeriodIngredientConsumptionDto>,
    pub summary: ReportsSummaryDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct NetworkInterfaceDto {
    #[serde(rename = "type")]
    pub iface_type: String,
    pub alias: String,
    pub ip: String,
    pub label_ar: String,
    pub label_en: String,
    pub label_fr: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ServerInfoDto {
    pub interfaces: Vec<NetworkInterfaceDto>,
    pub frontend_url: String,
}
