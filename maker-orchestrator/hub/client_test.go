package hub

import (
	"testing"
)

func TestParseSignalProtocol(t *testing.T) {
	cases := []struct {
		input   string
		want    string
		wantErr bool
	}{
		{"PIN_14_D_1", "PIN_14_D_1", false},
		{"PIN_11_A_15.4", "PIN_11_A_15.4", false},
		{"PIN_9_PWM_128_50", "PIN_9_PWM_128_50", false},
		{"PIN_14_D_2", "", true},       // valor digital inválido
		{"PIN_11_A", "", true},          // partes insuficientes
		{"INVALID", "", true},           // não começa com PIN_
		{"PIN_9_X_1", "", true},         // tipo de sinal desconhecido
	}
	for _, c := range cases {
		got, err := parseSignalProtocol(c.input)
		if c.wantErr && err == nil {
			t.Errorf("esperava erro para %q, não teve", c.input)
		}
		if !c.wantErr && err != nil {
			t.Errorf("não esperava erro para %q, mas teve: %v", c.input, err)
		}
		if !c.wantErr && got != c.want {
			t.Errorf("para %q: got %q, want %q", c.input, got, c.want)
		}
	}
}

func TestScanForbiddenImports(t *testing.T) {
	cases := []struct {
		code    string
		blocked bool
	}{
		{"import time\nprint('ok')", false},
		{"import os", true},
		{"IMPORT OS", true},              // case-insensitive
		{"x = __import__('os')", true},
		{"eval('1+1')", true},
		{"exec('x=1')", true},
	}
	for _, c := range cases {
		got := scanForbiddenImports(c.code)
		if c.blocked && got == "" {
			t.Errorf("esperava bloqueio para o código %q, mas não bloqueou", c.code)
		}
		if !c.blocked && got != "" {
			t.Errorf("não esperava bloqueio para o código %q, mas bloqueou com padrão: %q", c.code, got)
		}
	}
}
