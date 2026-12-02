package mes.config;


import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
//import org.springframework.security.config.annotation.web.configuration.WebSecurityCustomizer;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.RequestCacheConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import mes.domain.security.AjaxAwareLoginUrlAuthenticationEntryPoint;

import mes.domain.security.CustomAccessDeniedHandler;
import mes.domain.security.CustomAuthenticationFailureHandler;
import mes.domain.security.CustomAuthenticationManager;
import mes.domain.security.CustomAuthenticationSuccessHandler;
import org.springframework.beans.factory.annotation.Value;


@Configuration
@ComponentScan("mes.domain.security")
public class SecurityConfiguration {

    @Autowired
    private CustomAuthenticationSuccessHandler customAuthenticationSuccessHandler;

    @Autowired
    private CustomAuthenticationFailureHandler customAuthenticationFailureHandler;

    @Value("${server.servlet.session.cookie.name}")
    private String sessionCookieName;

    @Bean(name="authenticationManager")
    CustomAuthenticationManager authenticationManager() {
        return new CustomAuthenticationManager();
    }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {

        // 1. 헤더 설정
        http
                .headers(headers -> headers
                        .frameOptions(frame -> frame.sameOrigin())
                );

        // 2. CSRF 예외 경로 (기존 pda 및 기타 추가)
        http
                .csrf(csrf -> csrf
                        .ignoringAntMatchers(
                                "/api/files/upload/**",
                                "/popbill/webhook",
                                "/pda/**",
                                "/api/push/resubscribe"
                        )
                );

        // 3. 권한 설정 (기존 소스의 모든 permitAll 경로 통합)
        http
                .authorizeRequests(auth -> auth
                        .antMatchers(
                                // 기본 페이지 및 인증
                                "/login", "/logout", "/postLogin", "/intro", "/error", "/alive",
                                // 정적 리소스
                                "/resource/**", "/img/**", "/images/**", "/js/**", "/css/**",
                                "/assets_mobile/**", "/font/**", "/robots.txt", "/favicon.ico","/manifest.json",
                                // PDA 관련
                                "/pda/login", "/pda/app/version/**",   // 2026-12-02: 미라셀은 PDA 미사용 → /pda/** 전체 공개 제거
                                // API 및 외부 연동
                                "/useridchk/**", "/user-auth/**", "/user-auth/save",
                                "/popbill/webhook",   // 2026-12-02: /api/transaction/input/** 제거 (계좌·거래내역이 로그인 없이 조회·삭제되던 문제)
                                "/api/das_device", "/authentication/**",
                                "/sw.js"
                                ).permitAll()
                        .antMatchers("/setup").hasAuthority("admin")
                        .anyRequest().authenticated()
                );

        // 4. 로그인 설정
        http
                .formLogin(form -> form
                        .loginPage("/login")
                        .loginProcessingUrl("/postLogin")
                        .successHandler(customAuthenticationSuccessHandler)
                        .failureHandler(customAuthenticationFailureHandler)
                        .permitAll()
                );

        // 5. 로그아웃 설정
        http
                .logout(logout -> logout
                        .logoutUrl("/logout")
                        .logoutSuccessUrl("/login")
                        .invalidateHttpSession(true)
                        .deleteCookies(sessionCookieName)
                        .clearAuthentication(true)
                        .permitAll()
                );

        // 6. 예외 처리 및 기타 (기존 소스의 AjaxAware 및 AccessDenied 적용)
        http.httpBasic(httpBasic -> httpBasic.disable());

        http.exceptionHandling(exception -> exception
                .accessDeniedHandler(new CustomAccessDeniedHandler())
                .authenticationEntryPoint(new AjaxAwareLoginUrlAuthenticationEntryPoint("/login"))
        );

        return http.build();
    }
}

