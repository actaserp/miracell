package mes.app.support;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import mes.app.support.service.KpiPlanService;
import mes.domain.model.AjaxResult;

/**
 * KPI 사업계획서 기준 (1공장 조립 용기).
 * 화면: KPI 시간당 생산량 · KPI 공정불량률 상단 패널 (static/js/kpi/kpiPlan.js)
 */
@RestController
@RequestMapping("/api/support/kpi_plan")
public class KpiPlanController {

	@Autowired
	KpiPlanService service;

	/** 월별 — start_month / end_month : "yyyy-MM" */
	@GetMapping("/monthly")
	public AjaxResult monthly(@RequestParam("start_month") String startMonth,
							  @RequestParam("end_month") String endMonth) {
		AjaxResult r = new AjaxResult();
		try {
			r.data = service.getMonthly(startMonth, endMonth);
		} catch (Exception e) {
			r.success = false;
			r.message = e.getMessage();
		}
		return r;
	}

	/** 일별 근거표 — month : "yyyy-MM" */
	@GetMapping("/daily")
	public AjaxResult daily(@RequestParam("month") String month) {
		AjaxResult r = new AjaxResult();
		try {
			r.data = service.getDaily(month);
		} catch (Exception e) {
			r.success = false;
			r.message = e.getMessage();
		}
		return r;
	}
}
