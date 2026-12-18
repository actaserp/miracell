package mes.app.support.service;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.stereotype.Service;

import mes.domain.services.SqlRunner;

/**
 * KPI — 사업계획서(1.5 핵심성과지표) 기준 집계.
 *
 * ★ 대상은 「1공장 조립(bsc02) 용기」 하나다.
 *   사업계획서 15쪽 근거표(2025-12)의 4,573개가 전부 「BSC+③ 용기 Only」 반제품이다.
 *   전 공정을 더하면(UphService·KpiDefectRateService) 세척 수량이 분자·분모를 키워
 *   구축 전 값과 비교할 수 없는 숫자가 된다. 그 두 화면은 공정별 참고용으로 남긴다.
 *
 * ★ 완료(finished) 차수만 센다. 시작만 한 차수의 GoodQty 는 계획 수량이다.
 *
 *   시간당 생산량 = 양품 ÷ 근무시간          (공식 — 사업계획서와 같은 기준, 4573 ÷ 176)
 *                 = 양품 ÷ 조립 실작업시간   (참고 — equ_run 합집합)
 *   근무시간 = work_calendar(공장 1, 휴일 제외) 합. 그 달에 월력이 한 줄도 없으면
 *             평일 × 8h (공휴일 미반영). 진행 중인 달은 오늘까지만 센다.
 *
 *   공정 불량률 = 불량 ÷ (양품 + 불량) × 100
 *     불량 = 부적합 등록(defect_regist, 조립, 확정) 중 용기(조립 산출품)만
 *            — 사업계획서 근거표(양품 4,277 + 불량 296 = 4,573)가 용기 단위다.
 *            부품(고무·에어밴트) 폐기는 part_defect_qty 로 따로 내린다.
 *     장비 불량(mat_produce.DefectQty = 자동조립기 ErrCount) 은 따로 내린다.
 *     둘이 같은 불량을 두 번 세는지 확인되지 않아 화면에서 포함 여부를 고른다.
 *
 * 한 행 = 한 기간(월 또는 일). 데이터가 없는 기간도 행이 나온다.
 */
@Service
public class KpiPlanService {

	@Autowired
	SqlRunner sqlRunner;

	/** 월별 (start ~ end, "yyyy-MM") */
	public List<Map<String, Object>> getMonthly(String startMonth, String endMonth) {
		YearMonth s = YearMonth.parse(startMonth);
		YearMonth e = YearMonth.parse(endMonth);
		if (e.isBefore(s)) { YearMonth t = s; s = e; e = t; }
		return series(s.atDay(1), e.atDay(1), e.plusMonths(1).atDay(1), "1 month", "YYYY-MM");
	}

	/** 일별 근거표 (한 달, "yyyy-MM") */
	public List<Map<String, Object>> getDaily(String month) {
		YearMonth m = YearMonth.parse(month);
		return series(m.atDay(1), m.atEndOfMonth(), m.plusMonths(1).atDay(1), "1 day", "YYYY-MM-DD");
	}

	private List<Map<String, Object>> series(LocalDate from, LocalDate last, LocalDate to,
											 String step, String fmt) {
		MapSqlParameterSource p = new MapSqlParameterSource();
		p.addValue("d_from", from.toString());
		p.addValue("d_last", last.toString());
		p.addValue("d_to", to.toString());
		p.addValue("step", step);
		p.addValue("fmt", fmt);

		String sql = """
            WITH
            keys AS (
                SELECT g::date AS d, to_char(g, CAST(:fmt AS text)) AS k
                  FROM generate_series(CAST(:d_from AS date), CAST(:d_last AS date),
                                       CAST(:step AS interval)) g
            ),
            -- ① 조립 실적 (완료 차수, 1공장)
            prod AS (
                SELECT to_char(COALESCE(mp."EndTime", mp."StartTime", mp."_created"), CAST(:fmt AS text)) AS k,
                       SUM(COALESCE(mp."GoodQty", 0))::numeric   AS good,
                       SUM(COALESCE(mp."DefectQty", 0))::numeric AS eq_def,
                       COUNT(*)                                  AS produce_cnt,
                       string_agg(DISTINCT m."Name", ', ')       AS mats
                  FROM mat_produce mp
                  JOIN work_center wc ON wc.id = mp."WorkCenter_id"
                  JOIN process     pr ON pr.id = wc."Process_id"
                  LEFT JOIN material m ON m.id = mp."Material_id"
                 WHERE pr."Code" = 'bsc02'
                   AND mp."State" = 'finished'
                   AND COALESCE(mp._status, 'a') = 'a'
                   AND COALESCE(m."Factory_id", 1) = 1
                   AND COALESCE(mp."EndTime", mp."StartTime", mp."_created") >= CAST(:d_from AS date)
                   AND COALESCE(mp."EndTime", mp."StartTime", mp."_created") <  CAST(:d_to AS date)
                 GROUP BY 1
            ),
            -- 조립이 만드는 품목(용기). 실적이 한 번이라도 있는 품목
            asm_mat AS (
                SELECT DISTINCT mp."Material_id" AS mat_id
                  FROM mat_produce mp
                  JOIN work_center wc ON wc.id = mp."WorkCenter_id"
                  JOIN process     pr ON pr.id = wc."Process_id"
                 WHERE pr."Code" = 'bsc02' AND COALESCE(mp._status, 'a') = 'a'
            ),
            -- ② 부적합 등록 (조립, 확정)
            --    ★ 용기(조립 산출품) 불량만 KPI 에 넣는다. 고무·에어밴트 같은 부품 폐기는
            --      단위가 다르고(부품 개수), 결합불량이면 자재마다 행이 따로 생겨 더하면
            --      불량 용기 10개가 37개로 잡힌다. 구축 전 6% 도 용기 단위다.
            --      부품 불량은 part_def 로 따로 내려 화면에 참고로 보인다.
            def AS (
                SELECT to_char(d."DefectDate", CAST(:fmt AS text)) AS k,
                       SUM(CASE WHEN am.mat_id IS NOT NULL THEN COALESCE(d."DefectQty", 0) ELSE 0 END)::numeric AS reg_def,
                       COUNT(*) FILTER (WHERE am.mat_id IS NOT NULL) AS reg_cnt,
                       SUM(CASE WHEN am.mat_id IS NULL THEN COALESCE(d."DefectQty", 0) ELSE 0 END)::numeric AS part_def
                  FROM defect_regist d
                  JOIN process p ON p.id = d."Process_id"
                  LEFT JOIN asm_mat am ON am.mat_id = d."Material_id"
                 WHERE p."Code" = 'bsc02'
                   AND COALESCE(d."State", '') = 'confirmed'
                   AND COALESCE(d._status, 'a') = 'a'
                   AND d."DefectDate" >= CAST(:d_from AS date)
                   AND d."DefectDate" <  CAST(:d_to AS date)
                 GROUP BY 1
            ),
            -- ③ 조립 실작업시간 (equ_run 구간 합집합 — UphService 와 같은 병합)
            run_src AS (
                SELECT to_char(er."StartDate", CAST(:fmt AS text)) AS k,
                       er."StartDate" AS s, er."EndDate" AS e
                  FROM equ_run er
                  JOIN equ e2         ON e2.id = er."Equipment_id"
                  JOIN work_center wc ON wc.id = e2."WorkCenter_id"
                  JOIN process p2     ON p2.id = wc."Process_id"
                 WHERE p2."Code" = 'bsc02'
                   AND er."EndDate" IS NOT NULL
                   AND er."EndDate" > er."StartDate"
                   AND er."StartDate" >= CAST(:d_from AS date)
                   AND er."StartDate" <  CAST(:d_to AS date)
            ),
            run_ord AS (
                SELECT k, s, e,
                       MAX(e) OVER (PARTITION BY k ORDER BY s, e
                                    ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_max
                  FROM run_src
            ),
            run_grp AS (
                SELECT k, s, e,
                       SUM(CASE WHEN prev_max IS NULL OR s > prev_max THEN 1 ELSE 0 END)
                       OVER (PARTITION BY k ORDER BY s, e ROWS UNBOUNDED PRECEDING) AS g
                  FROM run_ord
            ),
            run_m AS (
                SELECT k, ROUND((SUM(EXTRACT(epoch FROM (e - s))) / 3600.0)::numeric, 2) AS run_hr
                  FROM (SELECT k, g, MIN(s) AS s, MAX(e) AS e FROM run_grp GROUP BY k, g) t
                 GROUP BY k
            ),
            -- ④ 근무시간 (근무월력, 1공장, 휴일 제외, 오늘까지)
            cal AS (
                SELECT to_char(c."DataDate", CAST(:fmt AS text)) AS k,
                       SUM(CASE WHEN COALESCE(c."HolidayYN", 'N') = 'Y' THEN 0
                                ELSE COALESCE(c."WorkHr", 0) END)::numeric AS hr
                  FROM work_calendar c
                 WHERE c."TableName" = 'factory' AND c."DataPk" = 1
                   AND c."DataDate" >= CAST(:d_from AS date)
                   AND c."DataDate" <  CAST(:d_to AS date)
                   AND c."DataDate" <= current_date
                 GROUP BY 1
            ),
            -- 월력이 등록된 달인지 (한 줄도 없으면 기본값을 쓴다)
            calm AS (
                SELECT to_char(c."DataDate", 'YYYY-MM') AS ym, COUNT(*) AS n
                  FROM work_calendar c
                 WHERE c."TableName" = 'factory' AND c."DataPk" = 1
                   AND c."DataDate" >= date_trunc('month', CAST(:d_from AS date))
                   AND c."DataDate" <  CAST(:d_to AS date)
                 GROUP BY 1
            )
            SELECT k.k                                   AS period,
                   COALESCE(pd.good, 0)                  AS good_qty,
                   COALESCE(pd.eq_def, 0)                AS eq_defect_qty,
                   COALESCE(df.reg_def, 0)               AS reg_defect_qty,
                   COALESCE(df.reg_cnt, 0)               AS reg_defect_cnt,
                   COALESCE(df.part_def, 0)              AS part_defect_qty,
                   COALESCE(pd.produce_cnt, 0)           AS produce_cnt,
                   COALESCE(pd.mats, '')                 AS mat_names,
                   COALESCE(rm.run_hr, 0)                AS run_hr,
                   CASE WHEN COALESCE(cm.n, 0) > 0 THEN COALESCE(cl.hr, 0) ELSE dflt.hr END AS work_hr,
                   CASE WHEN COALESCE(cm.n, 0) > 0 THEN 'calendar' ELSE 'default' END       AS work_hr_src
              FROM keys k
              LEFT JOIN prod  pd ON pd.k = k.k
              LEFT JOIN def   df ON df.k = k.k
              LEFT JOIN run_m rm ON rm.k = k.k
              LEFT JOIN cal   cl ON cl.k = k.k
              LEFT JOIN calm  cm ON cm.ym = to_char(k.d, 'YYYY-MM')
              CROSS JOIN LATERAL (
                    SELECT (COUNT(*) * 8)::numeric AS hr
                      FROM generate_series(k.d,
                                           (k.d + CAST(:step AS interval) - INTERVAL '1 day')::date,
                                           INTERVAL '1 day') g
                     WHERE EXTRACT(isodow FROM g) < 6
                       AND g::date <= current_date
              ) dflt
             ORDER BY k.d
            """;

		List<Map<String, Object>> rows = this.sqlRunner.getRows(sql, p);
		return rows == null ? new ArrayList<>() : rows;
	}
}
