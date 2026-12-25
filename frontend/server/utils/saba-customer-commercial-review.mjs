// Shared with SQLite transaction tests so approval cannot diverge from tested
// revision guard. D1 batch is atomic; unexpected duplicate demand rolls back.
export const insertCommercialDemandSql="INSERT INTO saba_commercial_demand_v1(request_id,line_number,shop,product_code,product_name,unit,quantity,due_date,urgent,kind,confirmed_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM saba_customer_order_requests_v1 WHERE request_id=? AND status='pending' AND revision=?)"
export const approveCustomerOrderSql="UPDATE saba_customer_order_requests_v1 SET status='approved',revision=revision+1 WHERE request_id=? AND status='pending' AND revision=?"
export const rejectCustomerOrderSql="UPDATE saba_customer_order_requests_v1 SET status='rejected',revision=revision+1 WHERE request_id=? AND status='pending' AND revision=?"
export function commercialDemandArgs(id,l,now,revision){return [id,l.line,l.shop,l.code,l.name,l.unit,l.quantity,l.dueDate,l.urgent?1:0,l.kind,now,id,revision]}

export const insertReviewAuditSql="INSERT INTO saba_customer_order_review_audit_v1(request_id,prior_revision,decided_at,decision,approval_context) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM saba_customer_order_requests_v1 WHERE request_id=? AND status='pending' AND revision=?)"
export function reviewAuditArgs(id,revision,now,decision,context){return [id,revision,now,decision,JSON.stringify(context),id,revision]}
