<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

class LdapLoginController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'ntlogin' => 'required|string|max:255',
            'password' => 'required|string|max:4096',
        ]);

        if (! extension_loaded('ldap')) {
            return response()->json(['error' => 'LDAP sign-in is unavailable. Enable the PHP LDAP extension on the server.'], 503);
        }

        $username = trim($request->ntlogin);
        $password = $request->password;

        $server = config('services.ldap.server');
        $domain = config('services.ldap.domain');
        $baseDn = config('services.ldap.base_dn');

        if (! $server || ! $domain || ! $baseDn) {
            return response()->json(['error' => 'LDAP sign-in is not configured.'], 503);
        }

        $userPrincipal = $username.'@'.$domain;

        $ldap = ldap_connect($server);

        if (! $ldap) {
            return response()->json(['error' => 'Cannot connect to LDAP'], 500);
        }

        ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
        ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
        ldap_set_option($ldap, LDAP_OPT_NETWORK_TIMEOUT, 10);

        $bind = @ldap_bind($ldap, $userPrincipal, $password);

        if (! $bind) {
            $invalidCredentials = ldap_errno($ldap) === 49;
            ldap_unbind($ldap);
            return response()->json(['error' => $invalidCredentials ? 'The NT Login or password is incorrect.' : 'Unable to reach LDAP sign-in. Please try again later.'], $invalidCredentials ? 401 : 503);
        }

        $search = @ldap_search($ldap, $baseDn, '(sAMAccountName='.ldap_escape($username, '', LDAP_ESCAPE_FILTER).')', ['displayname', 'mail', 'employeenumber', 'distinguishedname']);

        if (! $search) {
            ldap_unbind($ldap);
            return response()->json(['error' => 'LDAP search failed'], 500);
        }

        $entries = ldap_get_entries($ldap, $search);

        if (! $entries || $entries['count'] !== 1) {
            ldap_unbind($ldap);
            return response()->json(['error' => 'User not found'], 401);
        }

        $displayName = $entries[0]['displayname'][0] ?? $username;
        $email = $entries[0]['mail'][0] ?? '';
        $employeeNumber = $entries[0]['employeenumber'][0] ?? '';
        $dn = $entries[0]['distinguishedname'][0] ?? '';

        $dnParts = $dn !== '' ? ldap_explode_dn($dn, 1) : false;

        $ous = [];

        $domainParts = explode('.', strtolower($domain));

        for ($i = 1; $i < ($dnParts['count'] ?? 0); $i++) {
            if (! in_array(strtolower($dnParts[$i]), $domainParts, true)) {
                $ous[] = $dnParts[$i];
            }
        }

        session([
            'ldap_user' => $username,
            'ldap_name' => $displayName,
            'ldap_email' => $email,
            'ldap_ou' => $ous[2] ?? '',
            'employee_number' => $employeeNumber,
        ]);
        $request->session()->regenerate();

        ldap_unbind($ldap);

        return response()->json([
            'success' => true,
            'user' => [
                'ntlogin' => $username,
                'name' => $displayName,
                'email' => $email,
                'employee_number' => $employeeNumber,
                'ous' => $ous[2] ?? '',
            ],

        ]);
    }

    public function destroy(Request $request)
    {
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Signed out.']);
    }

    public function user(Request $request)
    {
        if (! $request->session()->has('ldap_user')) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        return response()->json(['user' => [
            'ntlogin' => $request->session()->get('ldap_user'),
            'name' => $request->session()->get('ldap_name'),
        ]]);
    }
}
