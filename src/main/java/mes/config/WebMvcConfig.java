package mes.config;


import mes.app.interceptor.SmartFactoryInterceptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;


@Configuration
public class WebMvcConfig implements WebMvcConfigurer{

    @Autowired
    private SmartFactoryInterceptor smartFactoryInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // 스마트공장 사업관리시스템 로그 수집 API (인증키가 있는 서버에서만 전송)
        registry.addInterceptor(smartFactoryInterceptor)
                .addPathPatterns("/**")
                .excludePathPatterns(
                        "/",
                        "/assets/**", "/css/**", "/js/**", "/images/**", "/resource/**",
                        "/font/**", "/img/**", "/*.ico", "/*.html",
                        "/api/common/**", "/user-auth/getspjangcd",
                        "/weather/**", "/sse/**", "/ws/**",
                        "/gui/**", "/api/system/**", "/api/popup/**"
                );
        //registry.addInterceptor(new GuiHttpInterceptor()).addPathPatterns("/gui/*");
        //registry.addInterceptor(new ApiHttpInterceptor()).addPathPatterns("/Api/*");
    }

    @Override
    public void addCorsMappings(CorsRegistry registry){
        registry.addMapping("/**")
                .allowedOrigins(
                        "http://localhost:8042", "http://actascld.co.kr:8042/", "http://mi.actascld.co.kr", "https://mi.actascld.co.kr"
                )
                .allowedMethods("GET", "POST", "PUT", "DELETE", "HEAD")
                .allowedHeaders("*")
                .allowCredentials(true);
    }
    

}
