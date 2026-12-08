<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class LoginTest extends TestCase
{
    public function test_ldap_session_and_logout_do_not_query_the_database(): void
    {
        DB::listen(function () { $this->fail('LDAP sessions must not query the database.'); });
        $this->getJson('/api/auth/user')->assertUnauthorized();
        $this->getJson('/api/auth/csrf')->assertOk()->assertJsonStructure(['token']);
        $this->withSession(['ldap_user' => 'test.user', 'ldap_name' => 'Test User'])
            ->getJson('/api/auth/user')->assertOk()
            ->assertExactJson(['user' => ['ntlogin' => 'test.user', 'name' => 'Test User']]);
        $this->postJson('/api/auth/logout')->assertOk()->assertSessionMissing('ldap_user');
        $this->getJson('/api/auth/user')->assertUnauthorized();
    }

    public function test_login_requires_ntlogin_and_password(): void
    {
        $this->postJson('/api/auth/login', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['ntlogin', 'password']);
    }

    public function test_login_is_routed_to_ldap_and_rate_limited(): void
    {
        $route = app('router')->getRoutes()->match(
            \Illuminate\Http\Request::create('/api/auth/login', 'POST')
        );
        $this->assertSame(\App\Http\Controllers\Auth\LdapLoginController::class.'@login', $route->getActionName());
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', [])->assertUnprocessable();
        }
        $this->postJson('/api/auth/login', [])->assertStatus(429);
    }

    public function test_missing_ldap_extension_returns_a_clear_error(): void
    {
        if (extension_loaded('ldap')) $this->markTestSkipped('LDAP extension is enabled.');
        $this->postJson('/api/auth/login', ['ntlogin' => 'test.user', 'password' => 'test-password'])
            ->assertStatus(503)->assertJsonPath('error', 'LDAP sign-in is unavailable. Enable the PHP LDAP extension on the server.');
    }
}
