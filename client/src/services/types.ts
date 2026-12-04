
export type User = { id:number; username:string; full_name?:string; role:string; tenantCode?:string; businessName?:string; distributor_id?:number|null }
export type Supplier = { id:number; supplier_code?:string; supplier_name:string }
export type Product = { id:number; sku:string; product_name:string; purchase_cost:string|number; distributor_price?:string|number; retail_price?:string|number; unit?:string; stock_qty?:string|number; is_active?:number; min_stock?:string|number; sales_moq?:string|number }
export type Location = { id:number; location_code:string; location_name:string; location_type:string }
export type Item = { product_id:string; quantity:string; unit_cost:string }
export type Options = { suppliers:Supplier[]; products:Product[]; locations:Location[]; cash_accounts:any[]; purchase_schema_missing?:string[] }

