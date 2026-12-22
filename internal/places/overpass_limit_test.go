package places

import (
	"strings"
	"testing"
)

func TestBuildQueryResultLimitByRadius(t *testing.T) {
	cases := []struct {
		radius int
		want   string
	}{
		{1500, "out center tags 600;"},
		{3000, "out center tags 600;"},
		{5000, "out center tags 1500;"},
	}
	for _, c := range cases {
		q := buildQuery(-0.5, 117.1, c.radius+gridMarginM, resultLimitFor(c.radius))
		if !strings.HasSuffix(q, c.want) {
			t.Errorf("radius %d: query %q tidak berakhir dengan %q", c.radius, q, c.want)
		}
	}
}
